// Greek / English and light / dark. Each device remembers its own choice.
// app.js always writes English; this file translates what appears on the page.
// Names that people typed (movies, places, shelves) are never translated.
const root = document.documentElement;
const load = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
let lang = load('lang', /^el\b/i.test(navigator.language) ? 'el' : 'en');
const some = (n, one, many) => n + ' ' + (Number(n) === 1 ? one : many);
const films = n => some(n, 'ταινία', 'ταινίες'), pics = n => some(n, 'φωτογραφία', 'φωτογραφίες');
const titles = n => some(n, 'τίτλος', 'τίτλοι'), spots = n => some(n, 'μέρος', 'μέρη');

const KINDS = {
    'Action': 'Δράση', 'Adventure': 'Περιπέτεια', 'Animation': 'Κινούμενα σχέδια', 'Comedy': 'Κωμωδία', 'Crime': 'Αστυνομική',
    'Documentary': 'Ντοκιμαντέρ', 'Drama': 'Δράμα', 'Family': 'Οικογενειακή', 'Fantasy': 'Φαντασίας', 'Greek cinema': 'Ελληνικός κινηματογράφος',
    'History': 'Ιστορική', 'Horror': 'Τρόμου', 'Musical': 'Μιούζικαλ', 'Mystery': 'Μυστηρίου', 'Romance': 'Ρομαντική',
    'Science fiction': 'Επιστημονική φαντασία', 'Thriller': 'Θρίλερ', 'War': 'Πολεμική', 'Western': 'Γουέστερν',
    'Digital file': 'Ψηφιακό αρχείο', 'Other': 'Άλλο'
};
const WORDS = {
    ...KINDS,
    'Family movie shelf': 'Οι ταινίες μας', 'Opening the collection…': 'Άνοιγμα της συλλογής…',
    'Which movie are you looking for?': 'Ποια ταινία ψάχνεις;', 'Search movies': 'Αναζήτηση ταινιών',
    'Add a movie': 'Νέα ταινία', 'Add many': 'Πολλές μαζί', 'View': 'Προβολή', 'Shelves': 'Ράφια', 'List': 'Λίστα', 'Map': 'Χάρτης',
    'Filter by place': 'Φίλτρο μέρους', 'Filter by format': 'Φίλτρο μορφής', 'Filter by genre': 'Φίλτρο είδους', 'Sort the list': 'Ταξινόμηση',
    'Title A–Z': 'Τίτλος Α–Ω', 'Newest added': 'Πιο πρόσφατα στη συλλογή', 'Newest film': 'Πιο νέα ταινία',
    'All places': 'Όλα τα μέρη', 'All formats': 'Όλες οι μορφές', 'All genres': 'Όλα τα είδη', 'Lent out': 'Δανεισμένες', 'Select': 'Επιλογή',
    'No place yet': 'Χωρίς μέρος', 'New place…': 'Νέο μέρος…', 'New place': 'Νέο μέρος', 'Same new place': 'Το ίδιο νέο μέρος',
    'See list': 'Δες λίστα', 'Nothing here yet': 'Τίποτα εδώ ακόμα', 'Show more': 'Περισσότερες', 'No movie matches.': 'Δεν βρέθηκε ταινία.',
    'Clear search and filters': 'Καθαρισμός αναζήτησης και φίλτρων',
    'The shelves are empty': 'Τα ράφια είναι άδεια', 'Start with one shelf.': 'Ξεκίνα με ένα ράφι.',
    'Give the place a name, such as “Living room, TV cabinet”, then add what is on it.': 'Δώσε ένα όνομα στο μέρος, π.χ. «Σαλόνι, έπιπλο τηλεόρασης», και πρόσθεσε ό,τι έχει.',
    'Add a whole shelf': 'Πρόσθεσε ένα ράφι', 'Add one movie': 'Πρόσθεσε μία ταινία',
    'Edit places': 'Αλλαγή μερών', 'Download list (CSV)': 'Λήψη λίστας (CSV)', 'Import list (CSV)': 'Εισαγωγή λίστας (CSV)', 'Sign out': 'Αποσύνδεση',
    'Saved in this browser only': 'Αποθήκευση μόνο σε αυτόν τον browser',
    'Move to place': 'Μετακίνηση σε μέρος', 'Move': 'Μετακίνηση', 'Delete': 'Διαγραφή', 'Done': 'Τέλος', 'Close': 'Κλείσιμο', 'Undo': 'Αναίρεση', 'Add': 'Προσθήκη', 'Save': 'Αποθήκευση',
    // map
    'Map of the house': 'Χάρτης του σπιτιού', 'Put the house on a map': 'Βάλε το σπίτι στον χάρτη', 'Choose a picture of your floor plan.': 'Διάλεξε μια εικόνα της κάτοψης.',
    'Then add your places on it and tap one to see its movies.': 'Μετά πρόσθεσε πάνω της τα μέρη σου και πάτησε ένα για να δεις τις ταινίες του.',
    'Choose a floor plan': 'Επιλογή κάτοψης', 'Change floor plan': 'Αλλαγή κάτοψης', 'Edit map': 'Επεξεργασία χάρτη', 'Zoom in': 'Μεγέθυνση', 'Zoom out': 'Σμίκρυνση',
    'Name of the new place': 'Όνομα του νέου μέρους', 'New place, such as Bedroom bookcase': 'Νέο μέρος, π.χ. Βιβλιοθήκη υπνοδωματίου', 'Add place': 'Προσθήκη μέρους',
    'Drag a place to move it.': 'Σύρε ένα μέρος για να το μετακινήσεις.', 'Drag its corner to change its size.': 'Σύρε τη γωνία του για να αλλάξεις το μέγεθος.',
    'Floor plan': 'Κάτοψη', 'Name of the selected place': 'Όνομα του επιλεγμένου μέρους', 'Rename': 'Μετονομασία', 'Take off map': 'Αφαίρεση από τον χάρτη', 'Delete place': 'Διαγραφή μέρους',
    'Not on the map yet': 'Δεν είναι ακόμα στον χάρτη', 'Tap a place to see its movies, or search to see where a movie is.': 'Πάτησε ένα μέρος για να δεις τις ταινίες του ή ψάξε για να δεις πού είναι μια ταινία.',
    'Press “Edit map” to add your first place.': 'Πάτησε «Επεξεργασία χάρτη» για να προσθέσεις το πρώτο μέρος.', 'Add movies here': 'Πρόσθεσε ταινίες εδώ',
    'That place is already on the map.': 'Αυτό το μέρος είναι ήδη στον χάρτη.', 'Another place already has that name.': 'Υπάρχει ήδη άλλο μέρος με αυτό το όνομα.',
    'That place already exists.': 'Αυτό το μέρος υπάρχει ήδη.', 'Renamed.': 'Μετονομάστηκε.', 'Restored.': 'Επαναφέρθηκε.',
    'This file is too large.': 'Το αρχείο είναι πολύ μεγάλο.', 'Try a smaller picture.': 'Δοκίμασε μικρότερη εικόνα.', 'This file can’t be opened.': 'Το αρχείο δεν ανοίγει.', 'Try a PNG, JPEG or SVG.': 'Δοκίμασε PNG, JPEG ή SVG.',
    // forms
    'Movie details': 'Στοιχεία ταινίας', 'Title': 'Τίτλος', 'Where is it?': 'Πού είναι;', 'Where are they?': 'Πού είναι;', 'Living room, TV cabinet': 'Σαλόνι, έπιπλο τηλεόρασης',
    'Exact spot': 'Ακριβής θέση', 'Shelf 2, left side': 'Ράφι 2, αριστερά', 'Choose a spot': 'Επιλογή θέσης', 'Format': 'Μορφή', 'Year': 'Έτος', 'Four digits, such as 1994': 'Τέσσερα ψηφία, π.χ. 1994',
    'Title in another language': 'Τίτλος σε άλλη γλώσσα', 'Genre': 'Είδος', 'Director and actors': 'Σκηνοθέτης και ηθοποιοί', 'Bought from': 'Αγοράστηκε από', 'Name of the video club': 'Όνομα του βίντεο κλαμπ',
    'Lent to': 'Δανεισμένη σε', 'Notes': 'Σημειώσεις', 'Show on map': 'Δες στον χάρτη', 'Save and add another': 'Αποθήκευση και επόμενη', 'Saving…': 'Αποθήκευση…',
    'Add many movies': 'Πρόσθεσε πολλές ταινίες', 'Titles, one per line': 'Τίτλοι, ένας σε κάθε γραμμή', 'Add movies': 'Προσθήκη ταινιών',
    'On a phone, Google Lens can copy the text from a photo of the shelf.': 'Στο κινητό, το Google Lens αντιγράφει το κείμενο από μια φωτογραφία του ραφιού.', 'Paste it here and tidy it up.': 'Επικόλλησέ το εδώ και διόρθωσέ το.',
    'Skip titles already in the collection': 'Παράλειψη τίτλων που υπάρχουν ήδη',
    'The titles still listed were not saved.': 'Οι τίτλοι που έμειναν στη λίστα δεν αποθηκεύτηκαν.',
    'Places in the house': 'Μέρη στο σπίτι', 'Bedroom, white bookcase': 'Υπνοδωμάτιο, λευκή βιβλιοθήκη', 'Place name': 'Όνομα μέρους',
    'Rename a place and every movie in it follows.': 'Αν μετονομάσεις ένα μέρος, αλλάζει σε όλες τις ταινίες του.', 'If you delete one, its movies stay in the collection under “No place yet”.': 'Αν διαγράψεις ένα, οι ταινίες του μένουν στη συλλογή, στο «Χωρίς μέρος».',
    // saving and signing in
    'Not saved.': 'Δεν αποθηκεύτηκε.', 'This Google account is not allowed to change the collection.': 'Αυτός ο λογαριασμός Google δεν μπορεί να αλλάξει τη συλλογή.',
    'Today’s free limit is used up.': 'Το σημερινό δωρεάν όριο εξαντλήθηκε.', 'Try again tomorrow.': 'Δοκίμασε ξανά αύριο.', 'This browser has no more room.': 'Ο browser δεν έχει άλλο χώρο.', 'Check your connection and try again.': 'Έλεγξε τη σύνδεσή σου και δοκίμασε ξανά.',
    'Whose shelves are these?': 'Ποιανού είναι τα ράφια;', 'Sign in with a Google account that belongs to the family.': 'Συνδέσου με έναν λογαριασμό Google της οικογένειας.', 'Sign in with Google': 'Σύνδεση με Google', 'Sign in to see the collection.': 'Συνδέσου για να δεις τη συλλογή.',
    'This account has no access': 'Αυτός ο λογαριασμός δεν έχει πρόσβαση', 'Add its email address to the Firestore rules, or choose another Google account.': 'Πρόσθεσε το email του στους κανόνες του Firestore ή διάλεξε άλλον λογαριασμό Google.',
    'The collection can’t be opened.': 'Η συλλογή δεν ανοίγει.', 'The collection opens again tomorrow.': 'Η συλλογή θα ανοίξει ξανά αύριο.', 'Reload the page to try again.': 'Φόρτωσε ξανά τη σελίδα.',
    'The collection is taking a while to load.': 'Η συλλογή αργεί να φορτώσει.', 'What you see may be out of date.': 'Αυτό που βλέπεις ίσως δεν είναι ενημερωμένο.',
    'You are offline.': 'Είσαι εκτός σύνδεσης.', 'Changes are kept on this device and sent when you are back online.': 'Οι αλλαγές μένουν στη συσκευή και στέλνονται μόλις συνδεθείς.',
    'This web address is not allowed yet.': 'Αυτή η διεύθυνση δεν επιτρέπεται ακόμα.', 'Google sign-in is not switched on.': 'Η σύνδεση με Google δεν είναι ενεργή.', 'In Firebase, open Authentication, Sign-in method, and enable Google.': 'Στο Firebase, άνοιξε Authentication, Sign-in method, και ενεργοποίησε το Google.',
    'The browser blocked the sign-in window.': 'Ο browser μπλόκαρε το παράθυρο σύνδεσης.', 'Allow pop-ups for this page and try again.': 'Επίτρεψε τα αναδυόμενα παράθυρα και δοκίμασε ξανά.', 'No connection.': 'Δεν υπάρχει σύνδεση.', 'Try again when you are online.': 'Δοκίμασε ξανά όταν συνδεθείς.',
    'Check it against the values in Firebase.': 'Σύγκρινέ το με τις τιμές στο Firebase.',
    // import
    'This file has no “Title” column.': 'Το αρχείο δεν έχει στήλη «Title».', 'The import stopped early.': 'Η εισαγωγή σταμάτησε νωρίς.', 'Import the same file again to finish: movies already added are skipped.': 'Κάνε ξανά εισαγωγή του ίδιου αρχείου για να ολοκληρωθεί: όσες μπήκαν ήδη παραλείπονται.',
    // photos
    'Read photos on this computer': 'Διάβασε φωτογραφίες σε αυτόν τον υπολογιστή', 'Send photos to the waiting list': 'Στείλε φωτογραφίες στη λίστα αναμονής', 'Stop reading': 'Διακοπή', 'Photos waiting to be read': 'Φωτογραφίες σε αναμονή', 'Read': 'Διάβασε',
    'First choose the place, spot and format above.': 'Πρώτα διάλεξε από πάνω μέρος, θέση και μορφή.', 'Then photograph that one shelf.': 'Μετά φωτογράφισε μόνο αυτό το ράφι.',
    'Open the app on the computer with Ollama to read them.': 'Θα διαβαστούν όταν ανοίξει η εφαρμογή στον υπολογιστή με το Ollama.',
    'The waiting list needs the new “photos” line in your Firestore rules.': 'Η λίστα αναμονής χρειάζεται τη νέα γραμμή «photos» στους κανόνες του Firestore.', 'Not sent.': 'Δεν στάλθηκε.', 'Add the new “photos” line to your Firestore rules.': 'Πρόσθεσε τη νέα γραμμή «photos» στους κανόνες του Firestore.',
    'Add or clear these titles first.': 'Πρώτα πρόσθεσε ή σβήσε αυτούς τους τίτλους.', 'Then press Read again.': 'Μετά πάτησε ξανά «Διάβασε».', 'Choose where these movies are first.': 'Πρώτα διάλεξε πού είναι αυτές οι ταινίες.',
    'Keep the app open with a connection until they are sent.': 'Κράτα την εφαρμογή ανοιχτή με σύνδεση μέχρι να σταλούν.', 'You can choose the next shelf now.': 'Τώρα μπορείς να διαλέξεις το επόμενο ράφι.',
    'Looking for the model on this computer…': 'Αναζήτηση του μοντέλου στον υπολογιστή…', 'Reading the photo.': 'Διαβάζω τη φωτογραφία.', 'The first one takes longest…': 'Η πρώτη αργεί περισσότερο…', 'Compare them with the shelf before you add them.': 'Σύγκρινέ τους με το ράφι πριν τους προσθέσεις.',
    'Ollama is running, but it has no model that can see.': 'Το Ollama τρέχει, αλλά δεν έχει μοντέλο που βλέπει εικόνες.', 'In Git Bash, run: ollama pull qwen3-vl:4b-instruct': 'Στο Git Bash, τρέξε: ollama pull qwen3-vl:4b-instruct', 'Can’t reach Ollama.': 'Δεν βρίσκω το Ollama.',
    'Wait until the photos are read, or press Stop reading.': 'Περίμενε να διαβαστούν οι φωτογραφίες ή πάτησε «Διακοπή».', 'The movies were added, but the photos are still waiting.': 'Οι ταινίες προστέθηκαν, αλλά οι φωτογραφίες είναι ακόμα σε αναμονή.',
    // film details
    'Fill in details': 'Συμπλήρωση στοιχείων', 'Fill in missing details': 'Συμπλήρωση στοιχείων που λείπουν', 'Choose the right film': 'Επιλογή της σωστής ταινίας', 'Film details': 'Στοιχεία ταινιών', 'TMDB API key': 'Κλειδί API του TMDB',
    'Get a free key at themoviedb.org, under Settings, API.': 'Πάρε δωρεάν κλειδί από το themoviedb.org, στο Settings, API.', 'It is saved in your private database.': 'Αποθηκεύεται στην ιδιωτική σου βάση.', 'Film data from': 'Στοιχεία ταινιών από το',
    'Save key': 'Αποθήκευση κλειδιού', 'Change key': 'Αλλαγή κλειδιού', 'Checking the key…': 'Έλεγχος κλειδιού…', 'TMDB did not accept the key.': 'Το TMDB δεν δέχτηκε το κλειδί.', 'Check it and try again.': 'Έλεγξέ το και δοκίμασε ξανά.',
    'TMDB can’t be reached.': 'Το TMDB δεν απαντά.', 'Try again in a while.': 'Δοκίμασε ξανά σε λίγο.', 'Searching TMDB…': 'Αναζήτηση στο TMDB…', 'TMDB has no film with this title.': 'Το TMDB δεν έχει ταινία με αυτόν τον τίτλο.', 'Check the spelling.': 'Έλεγξε την ορθογραφία.', 'Not found.': 'Δεν βρέθηκε.',
    'Several films could match.': 'Ταιριάζουν πολλές ταινίες.', 'Choose yours under the title.': 'Διάλεξε τη δική σου κάτω από τον τίτλο.', 'Nothing was missing.': 'Δεν έλειπε τίποτα.', 'Every movie has its details.': 'Όλες οι ταινίες έχουν στοιχεία.',
    'Choose the right film for the others.': 'Διάλεξε τη σωστή ταινία για τις υπόλοιπες.', 'Press “Fill in missing details” for the rest.': 'Πάτησε «Συμπλήρωση στοιχείων που λείπουν» για τις υπόλοιπες.', 'The movies are saved, but without details.': 'Οι ταινίες αποθηκεύτηκαν, αλλά χωρίς στοιχεία.',
    // this file
    'Have I seen it?': 'Την έχω δει;', 'Seen': 'Την είδα', 'Not seen': 'Δεν την είδα', 'Seen or not': 'Είδα ή όχι', 'Filter by seen': 'Φίλτρο: αν την είδα', 'IMDb link': 'Σύνδεσμος IMDb', 'Open on IMDb': 'Άνοιγμα στο IMDb', 'Paste the film’s IMDb address': 'Επικόλλησε τη διεύθυνση της ταινίας στο IMDb', 'Theme': 'Εμφάνιση', 'Automatic theme': 'Αυτόματη εμφάνιση', 'Light theme': 'Φωτεινή εμφάνιση', 'Dark theme': 'Σκούρα εμφάνιση'
};
const RULES = [
    [/^(\d+) movies? in (\d+) places?(?:, (\d+) lent out)?$/, (_, a, b, c) => films(a) + ' σε ' + spots(b) + (c ? ', ' + some(c, 'δανεισμένη', 'δανεισμένες') : '')],
    [/^(\d+) movies?$/, (_, n) => films(n)], [/^(\d+) selected$/, (_, n) => some(n, 'επιλεγμένη', 'επιλεγμένες')], [/^(\d+) more$/, (_, n) => n + ' ακόμα'],
    [/^Add “(.+)”$/, 'Προσθήκη «$1»'], [/^Select (.+)$/, 'Επιλογή: $1'], [/^Lent to (.+)$/, 'Δανεισμένη σε: $1'], [/^Signed in as (.+)$/, 'Σύνδεση ως $1'],
    [/^You already have “(.+)”: (.+)\.$/, (_, a, b) => 'Έχεις ήδη το «' + a + '»: ' + b.replace('No place yet', WORDS['No place yet']).replace('no format', 'χωρίς μορφή') + '.'],
    [/^Saved “(.+)”\. Type the next one, or close\.$/, 'Αποθηκεύτηκε: «$1». Γράψε την επόμενη ή κλείσε.'], [/^Saved “(.+)”\.$/, 'Αποθηκεύτηκε: «$1».'],
    [/^Deleted (\d+) movies\.$/, (_, n) => 'Διαγράφηκαν ' + films(n) + '.'], [/^Deleted (\d+) photos?\.$/, (_, n) => 'Διαγραφή: ' + pics(n) + '.'], [/^Deleted “(.+)”\.$/, 'Διαγράφηκε: «$1».'],
    [/^Moved (\d+) to (.+)\.$/, (_, n, p) => 'Μετακίνηση: ' + films(n) + ' → ' + (WORDS[p] || p) + '.'],
    [/^Add (\d+) movies?$/, (_, n) => 'Προσθήκη: ' + films(n)], [/^Added (\d+) movies?\.$/, (_, n) => 'Προστέθηκαν: ' + films(n) + '.'], [/^(\d+) added\.$/, 'Προστέθηκαν: $1.'], [/^Adding (\d+) of (\d+)$/, 'Προσθήκη $1 από $2'],
    [/^(\d+) titles? (?:is|are) already in the collection or repeated in this list\.$/, (_, n) => titles(n) + (n === '1' ? ' υπάρχει' : ' υπάρχουν') + ' ήδη στη συλλογή ή δύο φορές στη λίστα.'],
    [/^Floor plan saved(?:, with (\d+) places?)?\.$/, (_, n) => 'Η κάτοψη αποθηκεύτηκε' + (n ? ', με ' + spots(n) : '') + '.'],
    [/^Importing (\d+) of (\d+)$/, 'Εισαγωγή $1 από $2'], [/^Imported (\d+) movies?(?:, skipped (\d+) already here)?\.$/, (_, n, s) => 'Εισαγωγή: ' + films(n) + (s ? ', παραλείφθηκαν ' + s + ' που υπήρχαν' : '') + '.'],
    [/^Sign-in failed \((.+)\)\.$/, 'Η σύνδεση απέτυχε ($1).'], [/^The connection to the collection was lost \((.+)\)\.$/, 'Χάθηκε η σύνδεση με τη συλλογή ($1).'], [/^Something in config\.js looks wrong \((.+)\)\.$/, 'Κάτι στο config.js δεν είναι σωστό ($1).'],
    [/^In Firebase, open Authentication, Settings, Authorized domains, and add (.+)\.$/, 'Στο Firebase, άνοιξε Authentication, Settings, Authorized domains, και πρόσθεσε το $1.'],
    [/^(\d+) photos? waiting to be read$/, (_, n) => pics(n) + ' σε αναμονή'], [/^(\d+) photos? · (.+) · sent by (.*)$/, (_, n, f, by) => pics(n) + ' · ' + (WORDS[f] || f) + ' · από ' + by], [/^Delete (\d+) photos?\?$/, (_, n) => 'Διαγραφή: ' + pics(n) + ';'],
    [/^Sending photo (\d+) of (\d+)…$/, 'Αποστολή φωτογραφίας $1 από $2…'], [/^(\d+) photos? sent\.$/, (_, n) => (n === '1' ? 'Στάλθηκε ' : 'Στάλθηκαν ') + pics(n) + '.'], [/^(\d+) photos? saved on this device\.$/, (_, n) => pics(n) + ' στη συσκευή.'], [/^Could not open: (.+)\.$/, 'Δεν άνοιξαν: $1.'],
    [/^Reading photo (\d+) of (\d+)\.$/, 'Διαβάζω τη φωτογραφία $1 από $2.'], [/^Reading (?:the photo|photo (\d+) of (\d+)): (\d+) titles? so far…$/, (_, a, b, n) => 'Διαβάζω τη φωτογραφία' + (a ? ' ' + a + ' από ' + b : '') + ': ' + titles(n) + ' μέχρι τώρα…'],
    [/^Found (\d+) titles?\.$/, (_, n) => (n === '1' ? 'Βρέθηκε ' : 'Βρέθηκαν ') + titles(n) + '.'], [/^Stopped after (\d+) titles?\.$/, (_, n) => 'Σταμάτησε στους ' + n + ' τίτλους.'], [/^The model stopped with an error: (.+)$/s, 'Το μοντέλο σταμάτησε με σφάλμα: $1'],
    [/^Check that it is running, that OLLAMA_ORIGINS allows (.+), and that the browser may use the local network\.$/, 'Έλεγξε ότι τρέχει, ότι το OLLAMA_ORIGINS επιτρέπει το $1 και ότι ο browser έχει άδεια για το τοπικό δίκτυο.'],
    [/^Look up (\d+) movies?$/, (_, n) => 'Αναζήτηση: ' + films(n)], [/^Looking up (\d+) of (\d+)…$/, 'Αναζήτηση $1 από $2…'], [/^(\d+) movies? (?:has|have) missing details\.$/, (_, n) => films(n) + ' με στοιχεία που λείπουν.'],
    [/^Filled in from TMDB: (.+)\. Check it, then save\.$/, 'Συμπληρώθηκε από το TMDB: $1. Έλεγξέ το και αποθήκευσε.'], [/^Filled in (\d+) of (\d+)\.$/, 'Συμπληρώθηκαν $1 από $2.'], [/^Details filled in for (\d+) of (\d+)\.$/, 'Συμπληρώθηκαν στοιχεία για $1 από $2.']
];
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function one(s) {
    if (has(WORDS, s)) return WORDS[s];
    for (const [re, to] of RULES) if (re.test(s)) return s.replace(re, to);
    return null;
}
function greek(s) {
    const t = s.replace(/\s+/g, ' ').trim(); if (!t) return s;
    const out = one(t) ?? t.split(/(?<=[.?!…]) /).map(x => one(x) ?? x).join(' ');
    return s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
}

/* parts that hold names people typed: only the app's own words in them change */
const NAMES = '.spine, .tag, .spot, .chip, .sh h2, .row strong, .row small, .row .at, #phList strong, #dtList strong, #dtList small';
const PLACES = '#fPlace option, #mPlace option, #bPlace option, #pickPlace option';
function nameText(s, el) {
    const t = s.trim(), put = x => s.replace(t, () => x);
    if (t === 'No place yet' || t === 'Not found. Check the spelling.') return greek(s);
    if (t.startsWith('No place yet, ')) return put(WORDS['No place yet'] + t.slice(12));
    if (el.closest('[data-add]')) return put(t.replace(/^Place “(.+)”$/, 'Βάλε το «$1»'));
    if (el.matches('.row small') && t.includes(' · ')) return put(t.split(' · ').map((x, i) => i && has(KINDS, x) ? KINDS[x] : x).join(' · '));
    return s;
}
function textFor(s, el) {
    if (lang !== 'el' || !el || el.closest('[data-own], style, script, textarea')) return s;
    if (el.matches(PLACES)) return ['', '+', '-'].includes(el.value) ? greek(s) : s;
    return el.closest(NAMES) ? nameText(s, el) : greek(s);
}
function attrFor(s, el, a) {
    if (lang !== 'el' || el.closest('[data-own]')) return s;
    if (el.matches('.spine')) return s.replace(/ \(lent to (.+)\)$/, ' (δανεισμένη σε: $1)');
    if (el.matches('.spot')) return a === 'title' ? s : s.replace(/, (\d+) movies?$/, (_, n) => ', ' + films(n));
    return greek(s);
}
const texts = new WeakMap(), attrs = new WeakMap(), ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
function doText(n) {
    let r = texts.get(n);
    if (!r || n.data !== r.out) texts.set(n, r = { en: n.data });
    r.out = textFor(r.en, n.parentElement);
    if (n.data !== r.out) n.data = r.out;
}
function doAttrs(el) {
    for (const a of ATTRS) {
        const v = el.getAttribute(a); if (v === null) continue;
        const all = attrs.get(el) || {}; attrs.set(el, all);
        if (!all[a] || v !== all[a].out) all[a] = { en: v };
        all[a].out = attrFor(all[a].en, el, a);
        if (v !== all[a].out) el.setAttribute(a, all[a].out);
    }
}
function translate(node) {
    if (node.nodeType === 3) return doText(node);
    if (node.nodeType !== 1) return;
    doAttrs(node);
    const walk = document.createTreeWalker(node, 5);
    while (walk.nextNode()) walk.currentNode.nodeType === 3 ? doText(walk.currentNode) : doAttrs(walk.currentNode);
}

/* the two controls in the header */
document.head.insertAdjacentHTML('beforeend', `<style>
.prefs{display:flex;gap:8px;justify-content:flex-end;margin:-6px 0 8px}
.prefs button,.prefs select{width:auto;background:transparent;color:#fff;border:1px solid #c48aa1;border-radius:6px;min-height:44px;padding:0 12px;font-weight:600}
.prefs option{background:#fff;color:#260a16}.prefs :focus-visible{outline-color:#ffd43b}
:root[data-theme=dark] #planImg{filter:brightness(.82)}
@media(prefers-color-scheme:dark){:root:not([data-theme]) #planImg{filter:brightness(.82)}}
</style>`);
document.querySelector('.top .in').insertAdjacentHTML('afterbegin', `<div class="prefs">
  <button type="button" id="themePick" aria-label="Dark theme"></button>
  <button type="button" id="langBtn" data-own></button></div>`);
const langBtn = document.getElementById('langBtn'), themePick = document.getElementById('themePick');
function setTheme(t) { if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme; }
setTheme(load('theme', 'auto'));
themePick.onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    keep('theme', dark ? 'light' : 'dark'); setTheme(dark ? 'light' : 'dark');
};
function setLang() {
    root.lang = lang; document.title = lang === 'el' ? WORDS['Family movie shelf'] : 'Family movie shelf';
    langBtn.textContent = lang === 'el' ? 'English' : 'Ελληνικά'; langBtn.lang = lang === 'el' ? 'en' : 'el';
    translate(document.body);
}
langBtn.onclick = () => { lang = lang === 'el' ? 'en' : 'el'; keep('lang', lang); setLang(); };
setLang();
new MutationObserver(list => {
    if (lang !== 'el') return;
    for (const m of list) if (m.type === 'childList') m.addedNodes.forEach(translate); else if (m.type === 'attributes') doAttrs(m.target); else doText(m.target);
}).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });