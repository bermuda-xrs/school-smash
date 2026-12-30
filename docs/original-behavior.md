# Original School Smash behavior

Study notes for the public game at `https://dowazo.ai/school-smash`, written from REA 7.2.0 observations. This file records rules and numbers only. It does not include the original source, captured scripts, images, sounds, or raw REA dumps.

REA ran in this environment. `rea doctor` exited 1 because native decompilers (Ghidra, IDA, Hopper, and similar) are not installed. Website, JavaScript, and network commands still ran.

## How this was studied

Confirmed means REA captured or statically analyzed it, or a REA browser scenario observed the request.

- Website: Chrome DevTools Protocol inspection of the loaded page, including accessibility text, storage key names, and script sources.
- JavaScript: REA exported the captured scripts and statically analyzed the exported application. Game rules below were read from that captured game script.
- Network: a REA Playwright scenario loaded the page on a phone-sized viewport and recorded requests. The earlier passive inspection attached after load, so its network list was empty.

Inferred means the page text or code implies the behavior, but this study did not play a full scored run.

## Weapons

Confirmed: the help text says there are 13 weapons. The weapon table has exactly these 13, in this order. None of them has a purchase cost or a score unlock. Every weapon is available from the start.

Hotkeys: 1–9 select the first nine, 0 selects the tenth. The last three also use D, F, and M.

A cooldown starts when the weapon is used. During fever, cooldowns are ignored and existing cooldowns are cleared. Weapons with no listed cooldown can be used again immediately.

The original world uses 1 meter blocks. Radius and power below are the original blast numbers. Our rebuild maps those radii onto the OpenStreetMap voxel campus.

| Weapon | Cooldown | Main hit | Special effect |
| --- | --- | --- | --- |
| 축구공 | none | first contact radius about 5.7 m, power 40 | ball then rolls for 3 seconds and keeps hitting; a goal scores a 5000-point bonus before combo and fever |
| 운동화 | none | punches along the path, radius 4.2 m, power 30, then a final blast radius 5 m, power 24 | weaker than the cannon; stops after boring about 7 m into a wall |
| 대포 | none | bores along the path, radius 5.5 m, power 58, then a final blast radius 8 m, power 36 | digs a crater of depth 9 |
| 한정선 | none | first splat radius 11 m, power 46, dig 15; bounce splat radius 7 m, power 34, dig 9 | sticky rice cake bounces once and explodes a second time |
| 햄찌 | 3 s | runner blast radius 15 m, power 80, dig 18 | runs from the near ground to the tap and headbutts |
| 냥이 | 3 s | runner blast radius 17 m, power 90, dig 20 | runs to the tap and punches |
| 토순이 | 3 s | runner blast radius 19 m, power 95, dig 26 | runs to the tap and stomps |
| 급식판 | 2 s | cuts a horizontal slice, radius 6.8 m, about 2 m above and below the hit height | tray keeps flying and slicing; unsupported upper blocks can collapse |
| 도와조 | 3 s | runner blast radius 22 m, power 100, dig 30 | a large helper rises from the ground, runs to the tap, and punches; help text says about 100,000 points on a building, which varies by school |
| 미사일 | 1 s | impact blast radius 16 m, power 56, dig 21 | rises, then dives onto the tap |
| 다이너마이트 | none | each charge blast radius 12.5 m, power 38, dig 15 | sticks where thrown; up to 30 charges; does not explode until 기폭 |
| 불꽃놀이 | 2 s | 32 falling bursts of radius 6.4 m, power 42, plus one center burst radius 10 m, power 64 | rocket climbs above the tap, then bursts over the school |
| 운석 | 3 s | impact blast radius 25 m, power 72 | falls from the sky in 1.2 s; digs 12 to 14 floors; warning ring and scorch mark |

Confirmed from the blast helper: a block inside 75% of the radius is always removed; the outer quarter is removed only sometimes. Power falls off with distance. Our voxel game uses the radius and a power scale, not the original block physics.

## Schools

Confirmed: the deployed page embeds a fixed list of 816 schools. Each entry has a name, a region, a ranking key, and a map-file path. The public description also says 816 schools and 13 weapons.

The picker lists schools in Korean alphabetical order by name, then region. Search ignores spaces, treats 고등학교 as 고, and matches name, region, city, shortened names, and a small alias table. Duplicate school names are shown with the region.

Choosing a school fetches that school's prepared map JSON. If the map has no buildings, boundary, or field, the original fills in a generated example and may mark the row. This rebuild keeps OpenStreetMap search and the automatic building generator, and adds the fixed name/region list beside that search. It does not use the original prepared map files.

## Password screen

Confirmed from the loaded page and the game script. The password is not a site-wide gate. It protects a nickname account used for ranking.

- Nickname length is 2 to 10 characters.
- Password is exactly 4 digits.
- Two tabs: 처음이에요 registers a new nickname; 이미 있어요 logs into an existing one.
- A taken nickname is rejected. A missing nickname tells the player to register. A wrong password is rejected.
- The local fallback stores a SHA-256 hash mixed with the nickname, not the raw password. The script itself says this local hash is not real security.
- On the deployed site, REA observed `GET /api/mini-games/health`. If that health check succeeds, register, login, and ranking go to the server and a token is kept in local storage.
- If the player is already logged in, Start skips the password screen and opens school selection. Logout is in settings.
- If an old nickname has no password, the game clears it and asks again.
- Back from the password screen returns to the title screen.

This rebuild keeps the same screen and local accounts. It does not add a server.

## Scoring, combo, and fever

Confirmed:

- Each destroyed building block scores 10 points times the building value, then combo and fever multipliers. Props do not count as destroyed building blocks.
- A shot that scores, within 3 seconds of the previous scoring shot, raises the combo. Otherwise the combo restarts at 1.
- Combo multiplier is `1 + min(max(combo - 1, 0), 10) * 0.2`, so combo 2 is ×1.2 and the multiplier caps at ×3.
- Combo 8 starts fever if fever is not already running.
- Fever lasts 10 seconds. During fever, score is doubled again and weapon cooldowns do not apply.
- When fever ends, the combo resets.
- The run clock starts on the first attack. Reaching 1,000,000 points records the elapsed time for the speed board.

Inferred: the 도와조 “about 100,000 points” line is flavor text for a large blast, not a separate scoring rule.

## Detonator

Confirmed:

- Throwing dynamite only sticks a charge. It does not explode on impact.
- At most 30 unexploded charges can be stuck. The next throw is refused until the player detonates.
- 기폭 arms every stuck charge that is not already armed.
- Armed charges explode in placement order, 0.14 seconds apart, starting after 0.05 seconds.
- Detonate itself has no cooldown in the studied script.

## Ranking save flow

Confirmed:

- 저장하고 끝내기 is disabled until the first attack.
- Saving requires a logged-in nickname and a started run. A failed save can be retried.
- A save adds the run score to that school's total and replaces the player's best “most destruction” score if the new score is higher.
- The speed record is written as soon as the score crosses 1,000,000, even before the player finishes.
- Ranking tabs are 빠른 파괴 (time to 1,000,000), 많이 파괴 (best score), and 학교 순위 (sum of saved scores, with run count).
- Personal boards keep one best row per player across schools. School rank sums every saved run.
- With no server, the same boards are stored on the device. With the server, boards are fetched 100 rows at a time.

This rebuild keeps ranking on the device only.

## What was not fully studied

- A full play session through school load, scoring, fever, and save was not completed in the browser. Those rules come from the captured script and page text.
- Original map JSON contents, images, and sounds were not copied.
- Server ranking responses were not exercised beyond the health request observed on page load.
- Phone performance of the original 3D scene was not measured. The original lowers pixel ratio on coarse pointers or narrow screens.
