// Realistic demo identities and photos, shared by seed.js (new demo data) and refresh-demo.js (existing demo data).
// Names are common Filipino names. Photos are LINKS to free placeholder services, so the machine running the app needs internet:
//   - profile pictures: randomuser.me portraits (photos of people, made for demos and prototypes)
//   - post photos: picsum.photos (random real photos; reliable, but they do not match the item)
// Everything is deterministic: demo user #N always gets the same name, face and post photos, so re-running changes nothing.

const FEMALE = ['Maria', 'Ana', 'Rosa', 'Liza', 'Grace', 'Joy', 'Angelica', 'Jocelyn', 'Maricel', 'Cherry', 'Nenita', 'Lorna', 'Ruby', 'Cristina', 'Elena', 'Teresita', 'Marites', 'Divina', 'Rowena', 'Jasmine', 'Katrina', 'Bea', 'Camille', 'Nicole', 'Kristine', 'Michelle', 'Sheila', 'Arlene', 'Gemma', 'Imelda', 'Luz', 'Corazon', 'Patricia', 'Rhea', 'Jenny', 'Aileen', 'Charmaine', 'Dolores', 'Erlinda', 'Mylene']
const MALE = ['Juan', 'Jose', 'Mark', 'John', 'Rodel', 'Jericho', 'Carlo', 'Dennis', 'Ramon', 'Ronaldo', 'Edgar', 'Noel', 'Romeo', 'Arnel', 'Jomar', 'Kenneth', 'Christian', 'Paolo', 'Miguel', 'Gabriel', 'Angelo', 'Rey', 'Alvin', 'Benjie', 'Cesar', 'Danilo', 'Elmer', 'Felix', 'Gilbert', 'Harold', 'Ian', 'Jayson', 'Rolando', 'Allan', 'Reynaldo', 'Joel', 'Nestor', 'Efren', 'Ruel', 'Vincent']
const SURNAMES = ['Santos', 'Reyes', 'Cruz', 'Bautista', 'Ocampo', 'Garcia', 'Mendoza', 'Torres', 'Flores', 'Villanueva', 'Ramos', 'Aquino', 'Castillo', 'De Leon', 'Dela Cruz', 'Rivera', 'Navarro', 'Manalo', 'Domingo', 'Salazar', 'Fernandez', 'Valdez', 'Pascual', 'Soriano', 'Aguilar', 'Mercado', 'Dizon', 'Tolentino', 'Cabrera', 'Padilla', 'Estrada', 'Gonzales', 'Lopez', 'Morales', 'Rosales', 'Sarmiento', 'Velasco', 'Abad', 'Arevalo', 'Zafra']

const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '')

// n = the demo user's number (1, 2, 3...). `taken` = a Set of lowercase usernames already in use; the chosen username is added to it.
export function demoProfile(n, taken = new Set()) {
  const i = n - 1; const female = i % 2 === 0; const k = Math.floor(i / 2)
  const first = (female ? FEMALE : MALE)[k % (female ? FEMALE : MALE).length]
  const surname = SURNAMES[(k * 7 + 3 + (female ? 0 : 17)) % SURNAMES.length] // men are offset so a woman and a man with the same k do not share a surname
  const base = `${slug(first)}.${slug(surname)}`
  let username = base; for (let c = 2; taken.has(username); c++) username = `${base}${c}`
  taken.add(username)
  return {
    name: `${first} ${surname}`, username,
    avatar: `https://randomuser.me/api/portraits/${female ? 'women' : 'men'}/${(k * 3 + 7) % 100}.jpg`,
  }
}

// A photo for a post. picsum.photos serves random real photos and is very reliable, but the photo does NOT match the item.
// `seed` is any number; the same seed always gives the same photo, so re-running changes nothing.
export function postImage(post, seed = 0) {
  return `https://picsum.photos/seed/pasabuy${Math.abs(Math.trunc(seed)) % 1000}/400/400`
}

// The demo number from an email like demo70.mx1vpco5@example.com (stable: refresh-demo never changes emails). null if it isn't a demo account.
export const demoNumber = (email) => { const m = /^demo(\d+)\.[a-z0-9]+@example\.com$/i.exec(String(email || '')); return m ? Number(m[1]) : null }
