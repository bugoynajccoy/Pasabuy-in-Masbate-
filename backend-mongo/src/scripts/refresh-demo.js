// Gives the EXISTING demo accounts (Demo User N / demoN_xxxx) real-looking names, usernames and profile pictures,
// and gives their posts photos. Updates in place: ids, passwords, emails, likes, comments, offers and transactions are untouched.
// Usage: npm run refresh-demo -- --dry     (shows what would change, writes nothing)
//        npm run refresh-demo              (applies it; posts with no photo, or with an old loremflickr / 600px link, get a new 400px photo)
//        npm run refresh-demo -- --force   (replaces every photo on the demo users' posts)
// Demo accounts are recognised by their email (demoN.xxxx@example.com), so jake.b / jerume.a / bugoyna.jccoy and every real account are never touched.
// Safe to run again: the same demo user always gets the same name, face and photos.
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDb } from '../db.js'
import User from '../models/User.js'
import Post from '../models/Post.js'
import { demoProfile, postImage, demoNumber } from './demoProfiles.js'

const dry = process.argv.includes('--dry'); const force = process.argv.includes('--force')
await connectDb()

const all = await User.find({ role: 'user' }).select('email username name avatar').lean()
const demos = all.map((u) => ({ ...u, n: demoNumber(u.email) })).filter((u) => u.n !== null).sort((a, b) => a.n - b.n)
if (!demos.length) { console.log('No demo accounts found (emails like demo1.xxxx@example.com). Nothing to do.'); await mongoose.disconnect(); process.exit(0) }

const demoIds = new Set(demos.map((u) => String(u._id)))
const taken = new Set(all.filter((u) => !demoIds.has(String(u._id))).map((u) => u.username.toLowerCase())) // usernames of real accounts stay off-limits
const userOps = []; const preview = []
for (const u of demos) {
  const p = demoProfile(u.n, taken)
  if (u.name !== p.name || u.username !== p.username || u.avatar !== p.avatar) {
    userOps.push({ updateOne: { filter: { _id: u._id }, update: { $set: { name: p.name, username: p.username, avatar: p.avatar } } } })
    if (preview.length < 8) preview.push(`  ${u.username}  ->  ${p.username}  (${p.name})`)
  }
}

const posts = await Post.find({ userId: { $in: [...demoIds] }, ...(force ? {} : { $or: [{ image: '' }, { image: { $exists: false } }, { image: /loremflickr\.com|picsum\.photos\/seed\/pasabuy\d+\/600\/600/ }] }) }).select('type title').lean()
const postOps = posts.map((p) => ({ updateOne: { filter: { _id: p._id }, update: { $set: { image: postImage(p, parseInt(String(p._id).slice(-6), 16)) } } } }))

console.log(`${demos.length} demo accounts found. ${userOps.length} need a new name/username/picture, ${postOps.length} posts need a photo.`)
preview.forEach((l) => console.log(l))
if (dry) console.log('Dry run: nothing was written. Run again without --dry to apply.')
else {
  if (userOps.length) await User.bulkWrite(userOps)
  if (postOps.length) await Post.bulkWrite(postOps)
  console.log('Done. Refresh the app (Ctrl+Shift+R) to see the new names, pictures and photos.')
}
await mongoose.disconnect()
