"""Casts and speaks the lines of a case. Needs a graphics card; README.md says how to set it up.

  voices.py cast <work>    several tries of every voice, for somebody with ears to choose from   -> cast/<speaker>.<n>.wav
  voices.py moods <work>   the chosen voices (choice.json) in every mood, again to choose from   -> moods/<speaker>.<mood>.<n>.wav
  voices.py act <work>     what a character says in a mood, several takes, once more to choose
                           from. Again: more takes of the lines where none was convincing        -> takes/<key>.<reading>.<n>.wav
  voices.py speak <work>   everything else, checked by speech recognition and by the sound of
                           the voice, repeated if need be                                        -> lines/<key>.wav

The voices are invented by Qwen3-TTS, which also reads what is calm. It hardly acts: moods are played by VoxCPM2 (both
Apache 2.0). <work> is .asset-runs/voices/<case>, prepared by voice-lines.ts. Only what is missing is made, and what is to
be read differently by now. Any step may be stopped and goes on where it was. Prints ids and numbers, never a line.
"""

import gc
import hashlib
import json
import os
import shutil
import sys
import types
import unicodedata
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
import torch
from pypinyin import Style, lazy_pinyin

MODELS = Path(os.environ.get('MM_TTS_MODELS', Path.home() / 'mm-tts' / 'models'))
TRIES, MOOD_TRIES, MOODS_KEPT, LINE_TRIES = 8, 14, 5, 5
TAKES, MOST_TAKES = 4, 8  # one take in two is convincing. After two rounds without any, the calm voice says it
HELPING = os.environ.get('MM_HELPING') == '1'  # a second one beside `act`: starts at the other end and only records
BATCH, CHARACTERS = 12, 900  # lines that are spoken at a time, and how long they may be together
MEMORY = float(os.environ.get('MM_TTS_GB', 8))  # of the graphics card. Windows counts it, and some GB more, as memory of the machine
QUIET = -48  # dB, see hiss()
DRAGGING = 2.8  # syllables a second, see pace()
SAME_PERSON = 0.6  # see Faces
RATE = 24000  # what is shipped
CALM = '语气平静自然，语速适中，吐字干脆，像在屋里跟人面对面说话。'
DEVICE = 'cuda:0'


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def model(name):
    from qwen_tts import Qwen3TTSModel
    return Qwen3TTSModel.from_pretrained(str(MODELS / name), device_map=DEVICE, dtype=torch.bfloat16, attn_implementation='sdpa')


def tokens_for(texts):
    """12.5 codec frames a second; nobody here speaks slower than two characters a second."""
    return int(12.5 * (max(map(len, texts)) / 2 + 3))


# ───────────────────────── ears ─────────────────────────

class Ears:
    """Writes down what was said and compares it by sound, because a homophone is no mistake."""

    def __init__(self):
        sys.modules.setdefault('nagisa', types.ModuleType('nagisa'))  # Japanese word boundaries, which nobody needs here
        from qwen_asr import Qwen3ASRModel
        self.model = Qwen3ASRModel.from_pretrained(str(MODELS / 'Qwen3-ASR-0.6B'), device_map=DEVICE, dtype=torch.bfloat16, max_new_tokens=256)

    @staticmethod
    def sounds(text):
        kept = ''.join(c for c in text if unicodedata.category(c)[0] in 'LN')
        return lazy_pinyin(kept, style=Style.NORMAL)

    def errors(self, wavs, rate, texts):
        """Wrong, missing and additional syllables as a share of the text."""
        heard = self.model.transcribe(audio=[(wav, rate) for wav in wavs], language='Chinese')
        result = []
        for text, said in zip(texts, heard):
            a, b = self.sounds(text), self.sounds(said.text)
            row = list(range(len(b) + 1))
            for i, x in enumerate(a, 1):
                last, row[0] = row[0], i
                for j, y in enumerate(b, 1):
                    last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
            result.append(row[-1] / max(1, len(a)))
        return result


def trimmed(wav, rate, lead=0.04, tail=0.12):
    """Without the silence in front and behind, which would be heard as a slow answer."""
    frame = int(rate * 0.01)
    level = np.sqrt(np.convolve(wav ** 2, np.ones(frame) / frame, 'same'))
    loud = np.flatnonzero(level > max(level.max() * 0.02, 1e-4))
    if not len(loud):
        return wav[:0]
    return wav[max(0, loud[0] - int(lead * rate)):min(len(wav), loud[-1] + int(tail * rate))]


def hiss(wav, rate):
    """Level of the pauses against the level of the speech, in dB. Some of the invented voices come with a noisy room."""
    frame = int(rate * 0.02)
    count = len(wav) // frame
    if count < 5:
        return 0
    level = 20 * np.log10(np.sqrt((wav[:count * frame].reshape(count, frame) ** 2).mean(1)) + 1e-7)
    return float(np.percentile(level, 5) - np.percentile(level, 80))


def pace(wav, rate, text):
    """Syllables a second. Far off the usual means babbling, a repeated word or a line that broke off."""
    return len(Ears.sounds(text)) / max(0.1, len(wav) / rate)


# ───────────────────────── steps ─────────────────────────

def cast(work):
    speakers, ears, voice = load(work / 'cast.json')['speakers'], Ears(), model('Qwen3-TTS-12Hz-1.7B-VoiceDesign')
    (work / 'cast').mkdir(exist_ok=True)
    for speaker, role in speakers.items():
        missing = [n for n in range(1, TRIES + 1) if not (work / 'cast' / f'{speaker}.{n}.wav').exists()]
        for _ in range(5):
            if not missing:
                break
            wavs, rate = halving(lambda texts, instruct: voice.generate_voice_design(
                text=texts, instruct=instruct, language='Chinese', max_new_tokens=tokens_for(texts)),
                [role['reference']] * len(missing), [f"{role['persona']}{CALM}"] * len(missing))
            wavs = [trimmed(wav, rate) for wav in wavs]
            errors = ears.errors(wavs, rate, [role['reference']] * len(missing))
            for n, wav, error in list(zip(missing, wavs, errors)):
                if error <= 0.05 and hiss(wav, rate) < QUIET and pace(wav, rate, role['reference']) > DRAGGING:
                    sf.write(work / 'cast' / f'{speaker}.{n}.wav', wav, rate)
                    missing.remove(n)
        print(f'{speaker}: {TRIES - len(missing)} voices')


class Faces:
    """Tells whether two recordings are the same person. What all voices have in common is taken away first: without that
    everybody is 0.98 like everybody else."""

    def __init__(self, clone, work):
        self.clone, self.common = clone, 0
        self.common = torch.stack([self.of(*sf.read(file, dtype='float32')) for file in sorted((work / 'cast').glob('*.wav'))]).mean(0)

    def of(self, wav, rate):
        [item] = self.clone.create_voice_clone_prompt(ref_audio=(wav, rate), x_vector_only_mode=True)
        return item.ref_spk_embedding.float().flatten() - self.common

    def likeness(self, wav, rate, known):
        return float(torch.nn.functional.cosine_similarity(self.of(wav, rate), known, dim=0)) if len(wav) > rate * 0.5 else 0


def moods(work):
    speakers, choice = load(work / 'cast.json')['speakers'], load(work / 'choice.json')
    for folder in ('refs', 'moods', 'raw'):
        (work / folder).mkdir(exist_ok=True)
    for speaker in speakers:
        shutil.copyfile(work / 'cast' / f'{speaker}.{choice[speaker]}.wav', work / 'refs' / f'{speaker}.neutral.wav')
    wanted = [(speaker, mood, part) for speaker, role in speakers.items() for mood, part in role['moods'].items()
              if not (work / 'moods' / f'{speaker}.{mood}.1.wav').exists()]

    def raw(speaker, mood, n):
        return work / 'raw' / f'{speaker}.{mood}.{n}.wav'

    design = None
    for speaker, mood, part in wanted:
        if raw(speaker, mood, MOOD_TRIES).exists():
            continue
        design = design or model('Qwen3-TTS-12Hz-1.7B-VoiceDesign')
        # Half of them with the mood in front, which makes it stronger, half with the person in front, which keeps the voice.
        persona = speakers[speaker]['persona']
        manners = [f"{persona}{part['style']}", f"{part['style']}说话的人：{persona}"] * (MOOD_TRIES // 2)
        wavs, rate = halving(lambda texts, instruct: design.generate_voice_design(
            text=texts, instruct=instruct, language='Chinese', max_new_tokens=tokens_for(texts)), [part['reference']] * MOOD_TRIES, manners)
        for n, wav in enumerate(wavs, 1):
            sf.write(raw(speaker, mood, n), trimmed(wav, rate), rate)
    del design
    release()

    # The other models only now: together they would not fit.
    ears, clone = Ears(), model('Qwen3-TTS-12Hz-1.7B-Base')
    faces = Faces(clone, work)
    for speaker, mood, part in wanted:
        known, text = faces.of(*sf.read(work / 'refs' / f'{speaker}.neutral.wav', dtype='float32')), part['reference']
        wavs, rates = zip(*(sf.read(raw(speaker, mood, n), dtype='float32') for n in range(1, MOOD_TRIES + 1)))
        rate = rates[0]
        errors = ears.errors(wavs, rate, [text] * len(wavs))
        likeness = [faces.likeness(wav, rate, known) for wav in wavs]
        poor = [errors[i] > 0.05 or hiss(wav, rate) > QUIET or pace(wav, rate, text) < DRAGGING - 0.4 for i, wav in enumerate(wavs)]
        order = sorted(range(len(wavs)), key=lambda i: (poor[i], -likeness[i]))[:MOODS_KEPT]
        for n, i in reversed(list(enumerate(order, 1))):
            sf.write(work / 'moods' / f'{speaker}.{mood}.{n}.wav', wavs[i], rate)
        print(f'{speaker} {mood}: likeness {" ".join(f"{likeness[i]:.2f}" for i in order)}, {sum(poor)} poor', flush=True)


def is_acted(line):
    return line['speaker'] != 'narrator' and line['mood'] != 'neutral'


def act(work):
    speakers, chosen = load(work / 'cast.json')['speakers'], load(work / 'moods.json')
    lines = {name_of(line): line for line in load(work / 'lines.json') if is_acted(line)}
    heard = verdicts(work)
    folder = work / 'takes'
    folder.mkdir(exist_ok=True)
    wanted = [(name, n) for name in lines for n in range(1, TAKES + 1) if name not in heard]
    wanted += [(name, n) for name in lines if name in heard and not heard[name]['take'] for n in range(heard[name]['heard'] + 1, min(heard[name]['heard'] + TAKES, MOST_TAKES) + 1)]
    missing = [(name, n) for name, n in wanted if not (folder / f'{name}.{n}.wav').exists()]
    if HELPING:
        missing.reverse()
    if missing:
        play(work, folder, lines, speakers, chosen, missing)
        release()
    if HELPING:
        return

    report_file = work / 'takes-report.json'
    report = load(report_file) if report_file.exists() else {}
    fresh = [(name, n) for name, n in wanted if f'{name}.{n}' not in report]
    if fresh:
        ears, faces = Ears(), Faces(model('Qwen3-TTS-12Hz-1.7B-Base'), work)
        known = {speaker: faces.of(*sf.read(work / 'refs' / f'{speaker}.neutral.wav', dtype='float32')) for speaker in speakers}
        for name, n in fresh:
            wav, rate = sf.read(folder / f'{name}.{n}.wav', dtype='float32')
            line = lines[name]
            [error] = ears.errors([wav], rate, [line['say']])
            report[f'{name}.{n}'] = {'errors': round(error, 3), 'pace': round(pace(wav, rate, line['say']), 1), 'hiss': round(hiss(wav, rate)),
                                     'likeness': round(faces.likeness(wav, rate, known[line['speaker']]), 2)}
            if len(report) % 20 == 0 or (name, n) == fresh[-1]:
                report_file.write_text(json.dumps(report), encoding='utf-8')
    misread = sum(report[f'{name}.{n}']['errors'] > 0.05 for name, n in wanted)
    print(f'{len(lines)} lines in a mood, {len({name for name, _ in wanted})} to listen to, {len(wanted)} takes, {misread} of them misread', flush=True)


def play(work, folder, lines, speakers, chosen, takes):
    if not hasattr(torch.jit, 'script'):
        torch.jit.script = lambda fn: fn  # gone from the newest PyTorch; it only made two helpers of VoxCPM faster
    from voxcpm import VoxCPM
    actor = VoxCPM.from_pretrained(str(MODELS / 'VoxCPM2'), load_denoiser=False, optimize=False)
    rate = actor.tts_model.sample_rate
    for done, (name, n) in enumerate(takes, 1):
        file = folder / f'{name}.{n}.wav'
        if file.exists():
            continue  # by the one who helps
        line = lines[name]
        role, sample = speakers[line['speaker']]['moods'].get(line['mood']), chosen.get(line['speaker'], {}).get(line['mood'], 0)
        manner = {'text': f"({role['style'] if role else line['mood']}){line['say']}"}
        if sample:
            # Goes on speaking where the sample of the mood ends.
            manner = {'text': line['say'], 'prompt_wav_path': str(work / 'moods' / f"{line['speaker']}.{line['mood']}.{sample}.wav"), 'prompt_text': role['reference']}
        torch.manual_seed(100 + n)
        wav = actor.generate(**manner, reference_wav_path=str(work / 'refs' / f"{line['speaker']}.neutral.wav"), cfg_value=2.0, inference_timesteps=15)
        wav = librosa.resample(np.asarray(wav, 'float32').reshape(-1), orig_sr=rate, target_sr=RATE)
        half = folder / f'{name}.{n}.{os.getpid()}.part'
        sf.write(half, trimmed(wav, RATE), RATE, format='WAV')
        half.replace(file)
        if done % 20 == 0:
            print(f'{done} of {len(takes)} takes', flush=True)


def verdicts(work):
    """Of the listener: {"<key>.<reading>": {"take": <n>, 0 if none will do, "heard": how many there were}}"""
    file = work / 'takes.json'
    return load(file) if file.exists() else {}


def speak(work):
    speakers, ears, heard = load(work / 'cast.json')['speakers'], Ears(), verdicts(work)
    given_up = {name for name, verdict in heard.items() if not verdict['take'] and verdict['heard'] >= MOST_TAKES}
    lines = [line for line in load(work / 'lines.json') if not is_acted(line) or name_of(line) in given_up]
    clone = model('Qwen3-TTS-12Hz-1.7B-Base')
    faces, calm, known = Faces(clone, work), {}, {}
    for speaker in {line['speaker'] for line in lines}:
        file = work / 'refs' / f'{speaker}.neutral.wav'
        [calm[speaker]] = clone.create_voice_clone_prompt(ref_audio=str(file), ref_text=speakers[speaker]['reference'])
        known[speaker] = faces.of(*sf.read(file, dtype='float32'))
    (work / 'lines').mkdir(exist_ok=True)
    report_file = work / 'report.json'
    report = load(report_file) if report_file.exists() else {}

    def done(line):
        return (work / 'lines' / f"{line['key']}.wav").exists() and report.get(line['key'], {}).get('said') == digest(line['say'])

    todo = sorted((line for line in lines if not done(line)), key=lambda line: len(line['say']))
    best = {}
    for round_ in range(LINE_TRIES):
        again = []
        for batch in batches(todo):
            texts = [line['say'] for line in batch]
            wavs, rate = halving(lambda texts, prompts: clone.generate_voice_clone(
                text=texts, language='Chinese', max_new_tokens=tokens_for(texts), voice_clone_prompt=prompts), texts, [calm[line['speaker']] for line in batch])
            wavs = [trimmed(wav, rate) for wav in wavs]
            errors = ears.errors([wav if len(wav) > rate * 0.2 else np.zeros(rate, 'float32') for wav in wavs], rate, texts)
            for line, wav, error in zip(batch, wavs, errors):
                speed = pace(wav, rate, line['say'])
                like = faces.likeness(wav, rate, known[line['speaker']])
                # A short exclamation says little about a voice.
                stranger = max(0, SAME_PERSON - like) if len(line['say']) > 8 else 0
                fault = error + (0.5 if not 2.2 <= speed <= 7.5 else 0) + (0.3 if hiss(wav, rate) > QUIET + 8 else 0) + stranger
                if fault < best.get(line['key'], (9,))[0]:
                    best[line['key']] = (fault, wav, rate, error, speed, like)
                if fault > (0 if len(line['say']) < 25 else 0.04):
                    again.append(line)
                else:
                    keep(work, report, line, best.pop(line['key']))
            report_file.write_text(json.dumps(report), encoding='utf-8')  # it may be stopped at any time and goes on from here
        print(f'round {round_ + 1}: {len(todo) - len(again)} fine, {len(again)} again', flush=True)
        todo = again
        if not todo:
            break
    for line in todo:
        keep(work, report, line, best[line['key']])
    report_file.write_text(json.dumps(report), encoding='utf-8')
    wrong = [entry['errors'] for key, entry in report.items() if entry['errors'] > 0.08]
    strangers = [key for key, entry in report.items() if entry['likeness'] < SAME_PERSON - 0.1 and entry['seconds'] > 2.5]
    print(f'{len(lines)} lines, {sum(entry["seconds"] for entry in report.values()) / 60:.1f} minutes, {len(wrong)} with more than 8 % wrong syllables, '
          f'{len(strangers)} that sound like somebody else')


def halving(generate, texts, manners):
    """All at once, or in two halves if the memory does not last."""
    try:
        return generate(texts, manners)
    except torch.OutOfMemoryError:
        if len(texts) == 1:
            raise
    torch.cuda.empty_cache()
    half = len(texts) // 2
    first, rate = halving(generate, texts[:half], manners[:half])
    return [*first, *halving(generate, texts[half:], manners[half:])[0]], rate


def release():
    gc.collect()
    torch.cuda.empty_cache()


def batches(lines):
    """Every line of a batch takes as much memory as the longest."""
    batch = []
    for line in lines:
        if batch and (len(batch) == BATCH or (len(batch) + 1) * max(len(other['say']) for other in [*batch, line]) > CHARACTERS):
            yield batch
            batch = []
        batch.append(line)
    if batch:
        yield batch


def digest(text):
    return hashlib.sha1(text.encode()).hexdigest()[:8]


def name_of(line):
    """A line in one reading. Spelled differently it is another one."""
    return f"{line['key']}.{digest(line['say'])}"


def keep(work, report, line, take):
    _, wav, rate, error, speed, like = take
    sf.write(work / 'lines' / f"{line['key']}.wav", wav, rate)
    report[line['key']] = {'speaker': line['speaker'], 'said': digest(line['say']), 'seconds': round(len(wav) / rate, 2), 'errors': round(error, 3), 'pace': round(speed, 1), 'likeness': round(like, 2)}


if __name__ == '__main__':
    step, folder = sys.argv[1:3]
    torch.manual_seed(int(os.environ.get('MM_SEED', 7)))  # another one for another try at the same lines
    torch.cuda.set_per_process_memory_fraction(min(1, MEMORY * 2**30 / torch.cuda.get_device_properties(0).total_memory))
    {'cast': cast, 'moods': moods, 'act': act, 'speak': speak}[step](Path(folder))
