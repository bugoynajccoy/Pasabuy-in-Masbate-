import mongoose from 'mongoose'
import 'dotenv/config'

export async function connectDb() {
  mongoose.set('strictQuery', true)
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pasabuy')
  console.log('MongoDB connected')
}

export class HttpError extends Error { constructor(status, message) { super(message); this.status = status } }
export const fail = (status, message) => { throw new HttpError(status, message) }
export const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next) // async error wrapper
