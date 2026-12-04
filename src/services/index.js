// One import point for the UI. With VITE_API_BASE_URL set, every service talks to the Node + MongoDB API (apiServices.js);
// without it, the same services run on localStorage demo data. Components never know which one they got.
import { USE_API } from './config.js'
import * as api from './apiServices.js'
import { authService as lAuth } from './authService.js'
import { userService as lUser } from './userService.js'
import { postService as lPost } from './postService.js'
import { offerService as lOffer } from './offerService.js'
import { transactionService as lTx } from './transactionService.js'
import { paymentService as lPay } from './paymentService.js'
import { messageService as lMsg } from './messageService.js'
import { engageService as lEngage } from './engageService.js'
import { notificationService as lNotify } from './notificationService.js'
import { noteService as lNote } from './noteService.js'
import { reviewService as lReview } from './reviewService.js'
import { adminService as lAdmin, reportService as lReport } from './adminService.js'
import { verificationService as lVerify } from './verificationService.js'

const pick = (remote, local) => (USE_API ? remote : local)
export const authService = pick(api.authService, lAuth)
export const userService = pick(api.userService, lUser)
export const postService = pick(api.postService, lPost)
export const offerService = pick(api.offerService, lOffer)
export const transactionService = pick(api.transactionService, lTx)
export const paymentService = pick(api.paymentService, lPay)
export const messageService = pick(api.messageService, lMsg)
export const engageService = pick(api.engageService, lEngage)
export const notificationService = pick(api.notificationService, lNotify)
export const reviewService = pick(api.reviewService, lReview)
export const noteService = pick(api.noteService, lNote)
export const adminService = pick(api.adminService, lAdmin)
export const reportService = pick(api.reportService, lReport)
export const verificationService = pick(api.verificationService, lVerify)

export { METHODS as PAY_METHODS, AUTO_RELEASE_HOURS } from './paymentService.js' // constants only
export { conversationId } from './messageService.js' // pure helper, identical on the server
export { NOTE_MAX, NOTE_HOURS, NOTE_DURATIONS } from './noteService.js'
export { MAX_COMMENT } from './engageService.js'
export { ID_TYPES, REJECT_REASONS, statusOf } from './verificationService.js'
export { ServiceError } from './db.js'
