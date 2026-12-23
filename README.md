# Overdrive Bay (`Car-game-thingy`)

An offline **2.5D Open-World Car Sandbox Game** built for Android phones.

## Features
- **5 Seamless Open-World Districts** (`7200 × 7200` map):
  - **Neon Downtown** — 2.5D parallax skyscrapers, neon avenues, and Central Plaza fountain
  - **Sunset Coast & Pier** — Golden beaches, animated waves, boardwalk, and mega pier jump ramp
  - **Redrock Canyon** — Terracotta desert mesas, canyon oasis, and loose-dirt rally trails
  - **Harbor Stunt Park** — Mega jump ramps, drift arena, shipping container maze, and smashable barrels
  - **Pinewood Raceway** — Alpine lake, mountain forest, and the full Apex tarmac circuit
- **6 Unlockable Cars + Garage Customization** — Kuro RS, Silvia S-Zero, Vipera 69, Dune Crusher, Enforcer V8 (with toggleable police siren!), and Apex Valkyrie — with custom paints, neon underglow, and Engine/Drift/Nitro/Armor upgrades.
- **Dynamic World Activities** — 7 replayable open-world missions (Street Races, Drift Showdowns, Dockyard Demolition), 12 stunt jump ramps with personal distance records, 4 speed traps, 18 hidden golden supply crates, drive-thru repair shops, live traffic, and a 5-star Police Pursuit system (plus a Chill Mode toggle).
- **Mobile-First Controls & Audio** — Landscape multi-touch steering buttons (with thumb-slide support) or virtual joystick, procedural Web Audio engine/tire/nitro/siren synth, dynamic Day/Sunset/Night cycle with headlights, interactive minimap + Fast Travel, and native Android haptic feedback.

## Installing on Android
Download the latest `OverdriveBay-v*.apk` from the **[Releases](../../releases)** page on your Android phone and tap to install (enable "Install unknown apps" for your browser if prompted).

## Building the APK Locally
Requires JDK 11+ and Android SDK (`build-tools;35.0.0` and `platforms;android-35`):
```bash
chmod +x build-apk.sh
./build-apk.sh
```
The signed APK will be generated in `dist/OverdriveBay-v1.0.0.apk`.