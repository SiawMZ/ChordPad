# One-tap chord accompaniment: competitor research

Date: 2026-12-18. Goal: decide how our planned phone web app (PWA, 7 key-based chord buttons, joystick variations, voice leading, Block/Arpeggio, offline, free on Vercel) can be better or different, and whether we should build at all.

**How to read the evidence.** "Verified" = read on the product's own page or store listing this session. "Not stated" = the page does not say; it does not prove the feature is missing. Google Play listings could not be read by my fetch tool (returned empty pages), so **no Android review text was read first-hand**. Review evidence below comes from App Store pages and search-result snippets of Play reviews, and is thin. Tap-to-sound delay on Android has **not been measured by anyone I could find**; treat all latency statements as unverified.

---

## 1. Headline findings

1. **Chord Lab exists on Android.** The App Store listing (iPhone/iPad, $4.99 one-time, no subscription or IAP) describes "seven or eight keys, a joystick" with 8 joystick directions assignable to chord variations, strums, arpeggios, drones, 126 sounds, 40 rhythms, offline, no account. The Play Store package `dev.chordlab.android` (developer "Dede Albano", last updated 2026-12-16) carries the same description per APKPure. It never mentions HiChord, so "HiChord-inspired" is the user's/reel's framing, not the developer's. I could not read the Play page, so **Android price, rating and reviews are unverified**. This is the single most important competitor.
2. **HiChord is the real reference** (US$320, 7 buttons + 8-way joystick, 14 play modes). Hardware, so it's inspiration, not a substitute for a phone app.
3. **Everything else is weaker on the exact use case** (singing while playing from a chord sheet, on Android): most polished chord-pad apps are iOS-only, and the free browser tools are demos with no songs or setlist.

---

## 2. Comparison table

Feasibility = how realistic it is for us to copy the idea in a free Android-first PWA.

| # | Product | Platform | Price | How you pick chords | Variations | Strum / arpeggio | Voice leading | Transpose / capo | Saved songs | Sound | Offline | Tap latency | Feasibility to copy | Link |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **HiChord** (Pocket Audio) | Hardware | US$320 (all colours, per official shop) | Key-based: 7 buttons = 7 diatonic chords, plus 3 function buttons; 10 scales, 12 keys | 8-way joystick: up = minor, right = add 7, down-right = 9, up-right = dom 7, down = sus4, down-left = 6, left = dim, up-left = aug; stick holds position until centre-click | Yes: 14 modes incl. Play, Strum, Arpeggio, Drone, Sequencer, Drums | Inversions (3) and 5 octaves selectable; automatic voice leading not stated | Key change yes; capo n/a | Not stated; has 6-track looper and sequencer | 28 built-in instruments (analog, FM, sample) | Yes (device) | Vendor claim "<3 ms" (not independent) | Core idea: high. Joystick/hold behaviour is copyable; sound engine is not | [hichord.shop](https://hichord.shop/), [press](https://hichord.shop/pages/press) |
| 2 | **Chord Lab: Chord Synth** | iOS (verified); Android listing exists (unverified) | iOS $4.99 one-time, no IAP/subscription (verified). Android price not read | Key + octave; 7 or 8 keys, each customisable or built note by note; 4 quick chord-set slots | 8-direction joystick assignable to variations and octave | Chords, strums, arpeggios, drones; 40 rhythms | Not stated | Swipe to change key/octave; capo not stated | "Save shapes" and chord sets; songs/setlists not stated | 126 sounds, 15 effects (synth + sample) | Yes, no account | Not stated (changelog mentions "improved joystick response") | **Direct competitor**; our idea is nearly the same | [App Store](https://apps.apple.com/app/id6832087760), [APKPure](https://apkpure.net/chord-lab/dev.chordlab.android) |
| 3 | **Telepathic Instruments Orchid** | Hardware | £549 / US$649 (Sound On Sound, Oct 2026); launch price was US$549 | Root keyboard + chord-type matrix; "Key" mode auto-selects in-key chords | Voicing dials (inversions), extensions | 19 arpeggio/pattern modes, Perform knob for strums | Voicing dials move through inversions manually | n/a | Not stated; simple looper | Virtual analogue, FM, reed piano; 16 voices | Yes (device) | Not stated | Low (hardware, songwriting tool, not live accompaniment) | [SOS review](https://www.soundonsound.com/reviews/telepathic-instruments-orc-1-orchid) |
| 4 | **Omnichord OM-84 / Suzuki Q-Chord / OM-108** | Hardware | OM-108 about US$1,000 (Sweetwater listing); vintage OM-84 used-market only; Q-Chord price unreliable in results | Chord buttons (major/minor/7th, 36 buttons) | 84 chord combinations | Strumplate: slide finger to arpeggiate, plus rhythm patterns | Not stated | n/a | Phrase recorder only (OM-84) | Analog-style | Yes (device) | n/a | Strumplate idea copyable but different instrument | [Reverb OM-84](https://reverb.com/au/p/suzuki-omnichord-om-84), [Q-Chord](https://www.wikipedia.org/wiki/QChord) |
| 5 | **Clear Chords** | iPhone/iPad/Mac | Free, no IAP (verified) | Key-based pads in "common singing keys" | Not stated | 12 rhythm styles (Ballad, Waltz, Bolero, Pop, Simple Strum, etc.) | Not stated | Key selector only; capo not stated | Not stated; "no account, no cloud, no complex editor" | Steel and nylon guitar | Yes | Not stated | High (simple); closest in spirit to a singer's tool | [App Store](https://apps.apple.com/app/id6768692577) |
| 6 | **My Chord** | iPhone/iPad | Free with banner ads (ad-free via watching a video) | Manual grid of chords | Slash chords, dim7, mM7, 11th | Not stated | Not stated | "Pitch control" only | Yes: save/load/share progressions, layout presets | Piano, EP, acoustic/electric guitar, strings | Not stated | Not stated | High | [App Store](https://apps.apple.com/app/id953517029) |
| 7 | **Chords Pad** (Loop-Sessions) | iPhone/iPad | Free + IAP: all chords $2.49, sounds $0.99, remove ads $7.99 | Manual chord list per key, plus Custom Pad (any chord on any button) | Many types (7, sus, add9...); inversions shown; tensions paid | None listed | Inversions shown, not automatic | Progression transpose yes; capo not stated | Yes: pad sets and progressions | 28 sounds (9 free) | Not stated | Not stated | High | [App Store](https://apps.apple.com/app/id1462256877) |
| 8 | **Chordana Tap** (Casio) | iPhone/iPad | Free + $0.99 sound IAPs | From analysed chords of an imported song (not key-based) | White pads = full chords | Guitar pad arpeggio/chord, Rhythm Pad | Not stated | Key/tempo change of imported song | Imports your own audio files | Piano/guitar/strings packs | Not stated | Not stated | Low-medium: needs audio chord analysis; last update 2020 | [App Store](https://apps.apple.com/app/id675014142), [Casio](https://web.casio.com/app/en/tap/) |
| 9 | **Autoharp (Arlo Leach)** | iPhone/iPad | $1.99 + IAPs ($3.99 custom layouts) | Press chord bar, strum strings | None listed | Strum only | n/a | Not stated | Layouts only | Samples + effects | Not stated | Changelog shows repeated latency fixes; 3.8/5 from 9 ratings; complaint "chord keys too small" | Strum plate is copyable | [App Store](https://apps.apple.com/us/app/autoharp/id366274361) |
| 10 | **Accordo / C.ARP / Polychord / Omni** (Omnichord-style apps) | iOS only in results | Accordo $3.99; C.ARP $7.99 | Pick root, 8 chord types, strum strip | Limited | Strum strip / arpeggio | Not stated | Not stated | Not stated | Synth | Not stated | Not stated | Shows the strum-strip pattern; none on Android found | [Accordo](https://apps.apple.com/us/app/accordo/id1207078347), [C.ARP](https://apps.apple.com/au/app/c-arp/id1481916004) |
| 11 | **muted.io "Chords in Keys"** | Browser (desktop and phone) | Free, no ads, donation-supported | Pick one of 12 major/minor keys; click diatonic chords | 1st/2nd inversion, 7ths | Arpeggio patterns (up, down, random...), humanize, simple drum, BPM 60-165 | Not stated | Key select only | None (shows recent chords) | 5 simple sounds | Not stated | Not stated | Proves the web approach is feasible; also a free stopgap | [muted.io](https://muted.io/chords-in-keys) |
| 12 | **Harmonia** (browser) | Browser | Free, no account (per its page) | Keys 1-7 play diatonic chords of current key, circle-of-fifths UI | Not stated | Not stated | Not stated | Key change | None | Not stated | Not stated | Not stated | A toy; shows 1-7 idea exists on web | [Harmonia](https://arcade.pirillo.com/harmonia.html) |
| 13 | **Android piano/chord apps** (Piano Solo HD "Autochord", Chordz, Piano For You, Chordbot) | Android | Not read (Play pages blocked) | Autochord mode / key grid / progression builder | Varies | Varies | Not stated | Not stated | Chordbot: yes (builder, not tap pad) | Samples | Not read | Reviewers (snippets) report 1-2 s delay on some, chords "arpeggiated" by lag | Weak competition for our use case | [Piano Solo HD](https://play.google.com/store/apps/details?id=batalsoft.piano.solo.hd), [Chordz](https://play.google.com/store/apps/details?id=com.pronunciatorllc.bluebirdchordz), [Chordbot](https://play.google.com/store/apps/details?id=com.chordbot) |

Not found at all: an Android app (or website) that combines key-based 7 buttons, per-song saved chord slots with names, and automatic voice leading. HiChord Android/iOS companion apps exist only for sound uploads (per press kit), not as a player.

---

## 3. What users complain about, and the gaps

Evidence is limited; where it is a snippet or inference I say so.

**Complaints seen**
- **Android latency is the common pain.** Search snippets of Play reviews and developer replies: Piano For You's developer says latency is "a real pain on Android devices", reviewers say chords come out arpeggiated; a Chordz reviewer reports about 2 seconds delay (the developer replied that sound starts on finger lift). Piano Solo HD advertises low latency but one reviewer says it fails to play 3 keys at once. Autoharp's iOS changelog shows repeated latency work too. *(Snippets only; not read on Play.)*
- **Tiny or awkward chord buttons** (Autoharp review), **ads and paywalls on basic chords** (My Chord banners; Chords Pad charges $2.49 for tension chords and $7.99 to remove ads).
- **Missing basics** reviewers ask for: minor chords (My Chord), hold mode for chords (Accordo), a tap-to-play pad mode (Chordbot reviewer).
- **Intermittent silence** (Chords Pad review, 2021).
- **Price of the hardware**: HiChord US$320, Orchid US$649; Sound On Sound calls Orchid "a luxury item".

**Gaps nobody clearly fills (for a singer on Android reading chord sheets)**
1. **Song structure.** The key-based players (HiChord, Chord Lab, Clear Chords) let you play chords live; saved *songs* with chord slots in order (Verse/Chorus) and a setlist are not stated by any of them. Apps that do save progressions (My Chord, Chords Pad) are manual-chord grids on iOS.
2. **Chord names as the primary label.** Hardware shows numbers (Nashville system). A singer reads "G, Em, C, D" on a sheet. Apps with manual grids use names but not key-based 1-7 layout; none states both together plus instant key change that re-labels names.
3. **Capo/transpose for singing range.** Only key change is stated; "capo" as a concept (sheet says capo 2, but you play sounding key) is not stated anywhere.
4. **Smooth voice leading + sustain as a default.** Not stated by any product. HiChord and Orchid expose inversions as a manual control. Block chords re-struck from root position sound jumpy under a voice.
5. **Android first.** Chord Lab Android is brand new and unreviewed; the polished competitors (Clear Chords, Chords Pad, Omnichord-style apps) are iOS only.
6. **Singer-friendly accompaniment (quiet, steady, tempo-aware)**: only Clear Chords has named rhythm feels, and it is guitar-only and iOS.

---

## 4. Recommendation: how our app can be better (priority order)

1. **Song-first, not instrument-first: saved songs with named chord slots and a setlist.** Evidence: gap 1; competitors save "shapes" or progressions, not sheets. Each slot shows chord name and number (e.g. "Em  ·  3"), fits the up-to-8 slot plan, one tap per slot.
2. **Chord name + number together, with key and capo handling.** Evidence: gap 2 and 3. Changing key or "capo N" re-maps every slot name instantly so you can sing in your range while reading the original sheet. Cheap to build, and nobody states it.
3. **Automatic voice leading and sustain as the default, with a switch to raw block chords.** Evidence: gap 4; nobody states it. This is the thing that makes it sound like an accompanist rather than a chord-button toy.
4. **Prove tap-to-sound latency on your phone before anything else, and publish the number in the app.** Evidence: Android latency is the most-reported complaint. Honest caveat: a PWA (Web Audio) on Android may not reach native-app latency; the first build step (latency test) decides whether the PWA route is viable. If it fails, the fallback is a wrapped app, not a different feature set.
5. **Singer-friendly rhythm presets (a few strum/arpeggio patterns with BPM and a quiet "pad" option).** Evidence: Clear Chords is the only one with named feels, and it is iOS guitar-only. Keep to 3-4 patterns at first.
6. **Free, no ads, no account, works offline.** Evidence: ad/paywall complaints on My Chord and Chords Pad. This is a baseline, not a differentiator against Clear Chords or muted.io, but it beats Chord Lab ($4.99).

The joystick (HiChord-style variations) is worth including but is **not** a differentiator: Chord Lab already has it and HiChord defined it.

---

## 5. Honest note: should we use an existing product instead?

**Possibly yes, and the user should try it first.** Chord Lab on Android appears to deliver the same core idea (7 keys, joystick variations, strums/arpeggios, offline, no subscription). If it passes a 10-minute test on the user's phone (tap-to-sound feel, chord changes sounding smooth, enough free features, price acceptable), then for *playing chords by tap* there is little reason to rebuild it. I could not read its Play listing, so price, rating, reviews and Android latency are unknown; the user must check on-device.

**Build only if** Chord Lab (or Clear Chords on an iPhone, if available) lacks what a singer needs: saved songs with named chord slots, chord names shown with key/capo re-mapping, and smooth voice leading. Those three, not the joystick, are the case for building. If Chord Lab already covers them, use it and skip the build. For a free stopgap tonight, [muted.io](https://muted.io/chords-in-keys) lets you tap diatonic chords in any key on a phone browser (no songs, no saving).

**Suggested next step (no code):** install Chord Lab on the Android phone, play a familiar song from a chord sheet, and note: delay, whether changes sound smooth, whether you can save the song, and the price. That result decides build vs. use.

---

## 6. Things I could not verify

- Chord Lab Android: Play listing unreadable; price, rating, reviews, developer identity link to the iOS app (APKPure says "Dede Albano", App Store says "Daniel Timoteo Albano Produções"), latency.
- All Google Play pages (Chordbot, Chordz, Piano Solo HD): empty on fetch; Android review claims are search-snippet level.
- HiChord: no independent reviews or Reddit threads found; latency "<3 ms" and 28 instruments are vendor claims; automatic voice leading and song saving not stated; the manual PDF text was unreadable. HiChord's joystick mapping differs slightly between the Kickstarter description and the current press page; I used the current press page.
- Orchid: official page rate-limited; price from Sound On Sound (£549 / $649) and launch reports ($549).
- Omnichord/Q-Chord prices unreliable (OM-108 about US$1,000 per retailer snippet).
- Kickstarter page returned 403.
- No Reddit threads were read; Reddit search returned nothing relevant.
