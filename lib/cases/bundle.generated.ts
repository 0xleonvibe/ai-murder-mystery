// Written by scripts/case/bundle.mjs, do not edit. SERVER-ONLY: the case files hold the solutions.

import shanghai_room_file from '../../data/cases/shanghai-room.json' with { type: 'json' };
import shanghai_room_assets from '../../data/assets/shanghai-room.json' with { type: 'json' };
import shanghai_room_rects from '../../data/assets/shanghai-room.rects.json' with { type: 'json' };
import shanghai_room_voices from '../../data/assets/shanghai-room.voices.json' with { type: 'json' };
import storm_mansion_file from '../../data/cases/storm-mansion.json' with { type: 'json' };
import storm_mansion_assets from '../../data/assets/storm-mansion.json' with { type: 'json' };
import storm_mansion_rects from '../../data/assets/storm-mansion.rects.json' with { type: 'json' };
import storm_mansion_voices from '../../data/assets/storm-mansion.voices.json' with { type: 'json' };
import tang_magistrate_file from '../../data/cases/tang-magistrate.json' with { type: 'json' };
import tang_magistrate_assets from '../../data/assets/tang-magistrate.json' with { type: 'json' };
import tang_magistrate_rects from '../../data/assets/tang-magistrate.rects.json' with { type: 'json' };
import tang_magistrate_voices from '../../data/assets/tang-magistrate.voices.json' with { type: 'json' };
import tutorial_case_file from '../../data/cases/tutorial-case.json' with { type: 'json' };
import tutorial_case_assets from '../../data/assets/tutorial-case.json' with { type: 'json' };
import tutorial_case_rects from '../../data/assets/tutorial-case.rects.json' with { type: 'json' };
import tutorial_case_voices from '../../data/assets/tutorial-case.voices.json' with { type: 'json' };

/** `unknown` keeps authored text out of inferred types and compiler messages; the registry checks the contents. */
export const caseData: { id: string; file: unknown; assets: unknown; rects: unknown; voices: unknown }[] = [
  { id: 'shanghai-room', file: shanghai_room_file, assets: shanghai_room_assets, rects: shanghai_room_rects, voices: shanghai_room_voices },
  { id: 'storm-mansion', file: storm_mansion_file, assets: storm_mansion_assets, rects: storm_mansion_rects, voices: storm_mansion_voices },
  { id: 'tang-magistrate', file: tang_magistrate_file, assets: tang_magistrate_assets, rects: tang_magistrate_rects, voices: tang_magistrate_voices },
  { id: 'tutorial-case', file: tutorial_case_file, assets: tutorial_case_assets, rects: tutorial_case_rects, voices: tutorial_case_voices },
];
