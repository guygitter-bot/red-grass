# פרומפטים ל"טלפורט"

תבניות בניסוח שלנו, לפי המבנה של ניב צרפתי (הנוסח המקורי: https://znetwork10-stack.github.io/guides/living-room-to-thailand/).
ממלאים את `[...]`, משאירים באנגלית. **שינוי אחד בכל פרומפט**, וכל השאר נעול בשורת KEEP.

**KEEP** – להדביק בכל פרומפט של תמונה, ולרשום רק מה שיש לאדם באמת (משקפיים, זקן, קעקוע, תכשיט):
```
The person stays exactly the same: face, hair, [glasses], [beard], body shape, pose, both hands, size and position in the frame.
```

## א. מקום חדש  (מעלים: פריים מהצילום המקורי)
```
Edit this photo. Change ONLY the room around the person into [place, time of day].
[KEEP] The clothes stay the same too.
Ground: [sand / wood floor / pavement] under the feet, with a soft contact shadow.
Behind the person: [3-5 concrete things and where each one is: left, right, far].
Light: [direction and colour], with a gentle matching rim light on the person.
Nothing left from the original room, no other people. Looks like real smartphone footage, natural skin, vertical 9:16.
```
דוגמה – חוף בתאילנד: `a tropical beach in Thailand at golden hour` · `pale sand with a few footprints` ·
`calm turquoise water, two wooden longtail boats with coloured ribbons, tall green limestone cliffs, palm trees leaning in from the right` · `low warm sun from the back left`.

## ב. בגדים חדשים, אותו מקום  (מעלים: תמונת המקום המאושרת)
```
Edit this photo. Change ONLY the clothes: [top: cut, sleeve, colour, print], [bottom: length, colour, print], [shoes].
[KEEP]
The place, every object in it and the light stay identical. [No hat.] Photorealistic, natural fabric folds.
```
- בגדי ים צבעוניים: `loose short-sleeve turquoise surf shirt with one large yellow pineapple, loose knee-length hot pink board shorts with yellow flamingos`
- לוק של חופשה: `relaxed cream linen short-sleeve shirt with a faint dark-green palm-leaf print, knee-length light beige linen shorts, tan leather flip-flops`

## ג. אותו מקום, שעה או אווירה אחרת  (מעלים: התמונה עם הבגדים הרצויים)
```
Edit this photo. [KEEP] The clothes stay identical.
Same place, now [time of day / event]: [sky], [light sources and where they are], [2-4 objects and where they are].
[Optional: about a dozen adult guests in the mid-background, casually dressed, slightly out of focus.]
Keep clear empty space around the person. [Warm / neutral] key light on the face, [colours] rim light on the shoulders. Photorealistic, vertical 9:16.
```
דוגמה – מסיבת חוף בלילה: `deep blue-violet night sky` · `string lights between the palms, burning tiki torches, magenta and turquoise beams` ·
`wooden DJ booth on the right, fireworks high above the cliff`.

## ד. מקומות נוספים שמתאימים לא׳
משרד בקומה גבוהה מול קו הרקיע · רחוב ביפן בגשם עם שלטי ניאון · הר מושלג בזריחה · אולפן חדשות · שוק צבעוני · גג עם נורות בערב.
לבחור מקום שהקרקע והאור בו פשוטים; רצפה מבריקה, מראות ומים מתחת לרגליים – יותר טעויות.

## ה. חפץ ביד  (שתי תמונות: 1 = פריים **מאותו קטע**, 2 = הסצנה המאושרת)
```
Edit the FIRST image. From the first image keep the exact pose, head angle, expression, both arms and hands, size and position.
From the SECOND image take the place, the light and the clothes.
The hand on the [LEFT / RIGHT] side of the picture, exactly where it already is, firmly holds one [object, 2-3 details].
The fingers wrap around it and it stays in contact with the palm. Exactly one [object]. Photorealistic.
```
דוגמה: `fresh green coconut with a bamboo straw and a small orange paper umbrella`.

## ו. וידאו  (קטע המקור + התמונה המאושרת)
```
Edit the source video to match the reference image: use its background and its clothes, with natural movement in the background ([waves, leaves, people]).
Keep from the source video, unchanged: the face and identity, body shape, every gesture and head turn, lip movement and timing.
Static tripod camera. No cuts, no zoom, no added text.
```

## ז. וידאו עם חפץ ביד  (ו׳, ועוד השורה הזו)
```
For the whole video the hand on the [LEFT / RIGHT] side of the picture holds the [object] as in the reference image: attached to that hand, never let go, never floating, never crossing the body.
```
LEFT / RIGHT = הצד **בתמונה**, לא היד של האדם.

ב-Creative Claw: לקרוא למקורות `@Video1` ו-`@Image1` במקום "source video" / "reference image" אם `get_model_params` של המודל דורש.
