import type { Exercise } from '../lib/types'

export type SeedExercise = Omit<Exercise, 'id' | 'youtube_url' | 'is_active'>

const s = (
  name: string,
  primary_muscles: string[],
  secondary_muscles: string[],
  dumbbells_required: number,
  is_unilateral: boolean,
  required_equipment: string[],
  instructions: string,
  ceiling_safe = true
): SeedExercise => ({
  name,
  primary_muscles,
  secondary_muscles,
  dumbbells_required,
  is_unilateral,
  ceiling_safe,
  required_equipment,
  instructions
})

export const SEED_EXERCISES: SeedExercise[] = [
  // ---------- Rücken ----------
  s('Einarmiges Kurzhantelrudern auf der Ottomane', ['Latissimus', 'Oberer Rücken'], ['Bizeps', 'Hintere Schulter'], 1, true, ['bank'],
    'Knie und Hand derselben Seite auf der Ottomane abstützen, Rücken gerade. Hantel Richtung Hüfte ziehen, Ellbogen nah am Körper, kontrolliert absenken.'),
  s('Vorgebeugtes Kurzhantelrudern', ['Oberer Rücken', 'Latissimus'], ['Bizeps', 'Unterer Rücken'], 2, false, [],
    'Hüfte nach hinten schieben, Oberkörper ca. 45° vorgebeugt, Rücken neutral. Beide Hanteln zum Bauch ziehen und die Schulterblätter zusammenführen.'),
  s('Rudern in Bauchlage auf der Ottomane', ['Oberer Rücken', 'Latissimus'], ['Hintere Schulter', 'Bizeps'], 2, false, ['bank'],
    'Bäuchlings auf die Ottomane legen, Brust am Rand. Hanteln ohne Schwung nach oben ziehen. Nur möglich, wenn die Hanteln unten den Boden nicht berühren.'),
  s('Reverse Flys vorgebeugt', ['Hintere Schulter', 'Oberer Rücken'], [], 2, false, [],
    'Vorgebeugt, Arme leicht gebeugt. Hanteln seitlich bis auf Schulterhöhe führen. Leichtes Gewicht, Fokus auf die hintere Schulter.'),
  s('Kurzhantel-Pullover auf der Ottomane', ['Latissimus', 'Brust'], ['Trizeps', 'Core'], 1, false, ['bank'],
    'Rücklings auf der Ottomane, eine Hantel mit beiden Händen über der Brust. In leichtem Bogen hinter den Kopf absenken und zurückführen, Rippen unten halten.'),
  s('Rumänisches Kreuzheben mit Kurzhanteln', ['Beinbeuger', 'Gesäß'], ['Unterer Rücken', 'Unterarme'], 2, false, [],
    'Hanteln vor den Oberschenkeln, Knie leicht gebeugt. Hüfte weit nach hinten schieben, Hanteln nah am Bein bis unter die Knie führen, Rücken gerade, Hüfte nach vorn strecken.'),
  s('Einbeiniges Rumänisches Kreuzheben', ['Beinbeuger', 'Gesäß'], ['Core', 'Unterer Rücken'], 1, true, [],
    'Auf einem Bein stehen, Hantel in der Gegenhand. Oberkörper und freies Bein bilden eine Linie, die Hüfte bleibt parallel zum Boden.'),
  s('Kurzhantel-Shrugs', ['Oberer Rücken'], ['Unterarme'], 2, false, [],
    'Hanteln seitlich halten, Schultern gerade Richtung Ohren ziehen, kurz halten, langsam senken. Nicht kreisen.'),
  s('Band-Latzug kniend', ['Latissimus'], ['Bizeps', 'Oberer Rücken'], 0, false, ['band'],
    'Band oben am Türrahmen befestigen und davor knien. Band mit gestreckten Armen greifen, Ellbogen Richtung Hüfte ziehen, Brust raus.'),
  s('Band Pull-Aparts', ['Hintere Schulter', 'Oberer Rücken'], [], 0, false, ['band'],
    'Band schulterbreit vor der Brust halten, Arme gestreckt. Auseinanderziehen, bis das Band die Brust berührt, Schulterblätter zusammen.'),
  s('Face Pulls mit Band', ['Hintere Schulter', 'Oberer Rücken'], ['Schultern'], 0, false, ['band'],
    'Band auf Gesichtshöhe befestigen. Enden Richtung Stirn ziehen, Ellbogen hoch und außen, Daumen zeigen nach hinten.'),
  s('Band-Rudern sitzend', ['Latissimus', 'Oberer Rücken'], ['Bizeps'], 0, false, ['band'],
    'Mit gestreckten Beinen sitzen, Band um die Füße legen. Enden zum Bauch ziehen, Oberkörper aufrecht, Schulterblätter zusammen.'),
  s('Rückenstrecken in Bauchlage (Superman)', ['Unterer Rücken'], ['Gesäß', 'Oberer Rücken'], 0, false, [],
    'Bauchlage, Arme nach vorn. Arme, Brust und Beine gleichzeitig leicht anheben, 2 Sekunden halten, absenken. Blick zum Boden.'),
  s('Renegade Rows', ['Oberer Rücken', 'Core'], ['Latissimus', 'Brust', 'Trizeps'], 2, false, [],
    'Liegestützposition auf den Hanteln, Füße breit. Abwechselnd eine Hantel zur Hüfte ziehen, ohne die Hüfte zu verdrehen. Nur mit kippsicheren Hanteln.'),

  // ---------- Brust ----------
  s('Kurzhantel-Floor-Press', ['Brust', 'Trizeps'], ['Schultern'], 2, false, [],
    'Rücklings auf dem Boden, Knie angewinkelt. Hanteln absenken, bis die Oberarme den Boden berühren, kurz ablegen und wieder hochdrücken.'),
  s('Kurzhantel-Bankdrücken auf der Ottomane', ['Brust'], ['Trizeps', 'Schultern'], 2, false, ['bank'],
    'Rücklings auf der Ottomane, Füße fest am Boden. Hanteln seitlich der Brust absenken, Ellbogen ca. 45° vom Körper, nach oben drücken. Standfestigkeit der Ottomane prüfen.'),
  s('Kurzhantel-Flys auf der Ottomane', ['Brust'], ['Schultern'], 2, false, ['bank'],
    'Arme leicht gebeugt. Hanteln im Bogen seitlich absenken, bis ein Dehnen in der Brust spürbar ist, und zurückführen.'),
  s('Liegestütze', ['Brust', 'Trizeps'], ['Schultern', 'Core'], 0, false, [],
    'Hände etwas breiter als schulterbreit, Körper in einer Linie. Brust bis knapp über den Boden absenken und hochdrücken.'),
  s('Liegestütze mit erhöhten Füßen', ['Brust', 'Schultern'], ['Trizeps', 'Core'], 0, false, ['bank'],
    'Füße auf der Ottomane, Hände am Boden. Schwerere Variante mit Fokus auf die obere Brust.'),

  // ---------- Schultern ----------
  s('Kurzhantel-Schulterdrücken sitzend', ['Schultern'], ['Trizeps', 'Oberer Rücken'], 2, false, [],
    'Aufrecht sitzen, Rücken angelehnt. Hanteln von Schulterhöhe nach oben drücken. Vorher prüfen, ob oben genug Abstand zur Decke bleibt.'),
  s('Kurzhantel-Schulterdrücken stehend', ['Schultern'], ['Trizeps', 'Core'], 2, false, [],
    'Stehend die Hanteln von Schulterhöhe über den Kopf drücken. Bei niedriger Decke die sitzende Variante nutzen.', false),
  s('Seitheben', ['Schultern'], [], 2, false, [],
    'Hanteln mit leicht gebeugten Armen seitlich bis auf Schulterhöhe heben, kontrolliert absenken. Ohne Schwung.'),
  s('Arnold Press sitzend', ['Schultern'], ['Trizeps'], 2, false, [],
    'Sitzend, Handflächen zeigen zum Körper. Beim Hochdrücken die Hände nach außen drehen. Deckenabstand prüfen.'),

  // ---------- Arme ----------
  s('Kurzhantel-Bizepscurls', ['Bizeps'], ['Unterarme'], 2, false, [],
    'Ellbogen am Körper, Hanteln mit nach oben zeigenden Handflächen beugen, langsam absenken.'),
  s('Hammercurls', ['Bizeps', 'Unterarme'], [], 2, false, [],
    'Wie Bizepscurls, aber die Handflächen zeigen zueinander (Hammergriff).'),
  s('Trizeps-Kickbacks', ['Trizeps'], [], 1, true, ['bank'],
    'Abstützen wie beim einarmigen Rudern, Oberarm parallel zum Boden. Unterarm nach hinten strecken, der Oberarm bleibt ruhig.'),
  s('French Press auf der Ottomane', ['Trizeps'], [], 2, false, ['bank'],
    'Rücklings, Hanteln über der Brust. Nur die Unterarme beugen, Hanteln neben den Kopf absenken und wieder strecken.'),
  s('Dips an der Ottomane', ['Trizeps'], ['Brust', 'Schultern'], 0, false, ['bank'],
    'Hände hinter dem Körper auf der Ottomane, Beine nach vorn. Ellbogen bis ca. 90° beugen und hochdrücken. Ottomane muss rutschfest stehen.'),

  // ---------- Beine & Po ----------
  s('Goblet Squat', ['Quadrizeps', 'Gesäß'], ['Core'], 1, false, [],
    'Eine Hantel senkrecht vor der Brust halten. Tief in die Hocke, Knie in Richtung Zehen, Oberkörper aufrecht.'),
  s('Bulgarische Split Squats', ['Quadrizeps', 'Gesäß'], ['Beinbeuger', 'Core'], 2, true, ['bank'],
    'Hinteren Fuß auf die Ottomane legen. Mit dem vorderen Bein tief absenken, Oberkörper leicht nach vorn, über die Ferse hochdrücken.'),
  s('Ausfallschritte rückwärts', ['Quadrizeps', 'Gesäß'], ['Beinbeuger'], 2, true, [],
    'Mit Hanteln seitlich einen großen Schritt nach hinten, hinteres Knie Richtung Boden, über das vordere Bein zurück.'),
  s('Hip Thrust an der Couch', ['Gesäß'], ['Beinbeuger'], 1, false, ['bank'],
    'Oberer Rücken an der Couchkante, Hantel auf der Hüfte. Hüfte strecken, bis Oberschenkel und Oberkörper eine Linie bilden, oben anspannen.'),
  s('Einbeiniges Wadenheben', ['Waden'], [], 1, true, [],
    'Mit dem Fußballen auf einer Erhöhung stehen, Hantel in einer Hand, mit der anderen an der Wand abstützen. Langsam hoch und tief.'),
  s('Sumo-Kniebeuge mit Griffscheibe', ['Gesäß', 'Quadrizeps'], ['Core'], 0, false, ['griffscheibe'],
    'Breiter Stand, Fußspitzen nach außen. Griffscheibe mit beiden Händen vor dem Körper hängen lassen, tief beugen und hochdrücken.'),

  // ---------- Core ----------
  s('Unterarmstütz (Plank)', ['Core'], ['Schultern'], 0, false, [],
    'Unterarme unter den Schultern, Körper gerade. Bauch und Po anspannen, Position halten.'),
  s('Seitstütz', ['Core'], ['Schultern'], 0, true, [],
    'Seitlich auf dem Unterarm, Hüfte hoch, Körper in einer Linie. Danach Seite wechseln.'),
  s('Russian Twist mit Griffscheibe', ['Core'], [], 0, false, ['griffscheibe'],
    'Sitzend, Oberkörper leicht zurückgelehnt. Scheibe kontrolliert von Seite zu Seite führen.'),
  s('Dead Bug', ['Core'], [], 0, false, [],
    'Rückenlage, Arme nach oben, Knie im 90°-Winkel. Gegengleich Arm und Bein strecken, der untere Rücken bleibt am Boden.'),
  s('Farmer’s Hold', ['Unterarme', 'Oberer Rücken'], ['Core'], 2, false, [],
    'Schwere Hanteln seitlich halten, aufrecht stehen, Schultern unten. 30–45 Sekunden halten.')
]
