# Voices

The written lines of a case are spoken on a graphics card of your own. [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) invents
the voices and reads what is calm, [VoxCPM2](https://github.com/OpenBMB/VoxCPM) plays the moods (both Apache 2.0): in a blind
comparison it was believed twice as often. The game only ships the recordings: nothing here runs while somebody plays, and a
case without recordings is simply silent. Not spoken: the detective, descriptions of places and objects, tips, and everything a language model improvises.

## One time

Linux or WSL with an NVIDIA card (8 GB are enough) and Python 3.12:

```bash
python -m venv ~/mm-tts/.venv && source ~/mm-tts/.venv/bin/activate
pip install qwen-tts voxcpm soundfile librosa pypinyin
pip install --no-deps qwen-asr qwen-omni-utils   # its own list asks for another version of transformers
for m in Qwen3-TTS-12Hz-1.7B-VoiceDesign Qwen3-TTS-12Hz-1.7B-Base Qwen3-ASR-0.6B; do
  huggingface-cli download Qwen/$m --local-dir ~/mm-tts/models/$m
done
huggingface-cli download openbmb/VoxCPM2 --local-dir ~/mm-tts/models/VoxCPM2             # 15 GB together
```

## Every case

`content/cases/<id>/voices.json` describes how everybody sounds: `speakers.<id>.persona` (age, voice, manner),
`reference` (a neutral sentence that is not in the game), `moods.<emotion>.{style,reference}`, and at the top level `say` for
words that are read wrongly. `$W` is `.asset-runs/voices/<id>`.

```bash
node scripts/assets/voices/voice-lines.ts <id>   # everything that is spoken -> $W/cast.json, $W/lines.json
                                                 # `scenes` behind it: of the characters only the scenes, not every answer
python scripts/assets/voices/voices.py cast $W   # eight tries of every voice -> $W/cast/<speaker>.<n>.wav
                                                 # listen, write {"<speaker>": <n>} to $W/choice.json
python scripts/assets/voices/voices.py moods $W  # the chosen voices, five tries of every mood -> $W/moods
                                                 # listen, write {"<speaker>": {"<mood>": <n>}} to $W/moods.json,
                                                 # 0 where none is convincing: then the mood is only described
python scripts/assets/voices/voices.py act $W    # what the characters say in a mood, four takes a line -> $W/takes
                                                 # listen, write {"<key>.<reading>": {"take": <n>, "heard": 4}} to
                                                 # $W/takes.json, take 0 where none will do, and run it once more
python scripts/assets/voices/voices.py speak $W  # everything else, checked by speech recognition and for the right person
                                                 # -> $W/lines, $W/report.json
node scripts/assets/voices/build-voices.mjs <id> # -> public/voices/<id>, data/assets/<id>.voices.json
node scripts/case/bundle.mjs                     # makes them part of the game
```

On Windows the memory of the graphics card counts as memory of the machine: `act` and `speak` take about 12 GB from everybody
else, less with `MM_TTS_GB=6`. They may be stopped at any time and go on where they were.

`act` takes longest. With room for two on the card (12 GB each), a second one, `MM_HELPING=1 python … act $W`, records from the
other end until both meet.

Nothing replaces listening. The programs find misread words, noise and a voice that turned into somebody else's; they do not
hear whether a mood is convincing.

A recording belongs to its speaker and the exact text (`voiceKey` in `lib/cases/voices.ts`). A line that is changed afterwards
falls silent until `voice-lines.ts`, `speak`, `build-voices.mjs` and `bundle.mjs` have run again. They only make what is missing.
