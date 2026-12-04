import { Link } from 'react-router-dom'

// DRAFT terms for Pasabuy. Have a lawyer in the Philippines review and adjust this text before you launch publicly.
const UPDATED = 'November 29, 2026'
const SECTIONS = [
  ['1. About Pasabuy', ['Pasabuy is a platform where Requesters ask for items to be bought and brought to them, and Travelers offer to buy and deliver those items. By creating an account or using Pasabuy you agree to these Terms and the Privacy Policy below.']],
  ['2. Who can use Pasabuy', ['You must be at least 18 years old and able to enter into a binding agreement.', 'The information you give us (name, contact details, photo, ID) must be true and kept up to date. You may have one account only.', 'You are responsible for everything done through your account, so keep your password private and tell us if you think someone else is using it.']],
  ['3. Our role', ['Pasabuy only connects Requesters and Travelers. We do not buy, hold, inspect or deliver items ourselves, and we are not a party to the agreement between a Requester and a Traveler.', 'Verified badges mean an ID was reviewed. They are not a guarantee of anyone\'s conduct. Use your own judgement when you meet or deal with another user.']],
  ['4. Requests, offers and deliveries', ['Describe items, prices and destinations honestly and clearly. Travelers should only accept requests they can really fulfil, and Requesters should be ready to pay and receive the item.', 'Agreeing on price, the item and the hand-over place is between the Requester and the Traveler. Please meet in safe, public places.']],
  ['5. Payments', ['Payments made through Pasabuy are held while the delivery is in progress and released to the Traveler when the Requester confirms delivery, or automatically 48 hours after delivery if the Requester does not respond.', 'If there is a problem, report it before the payment is released so that it can be reviewed. Fees, if any, will be shown before you confirm a payment.']],
  ['6. What is not allowed', ['Illegal, stolen, counterfeit, dangerous or restricted items (for example drugs, weapons, and anything that cannot lawfully be carried or sold).', 'Scams, fake posts or reviews, impersonation, harassment, hate speech, or sharing someone else\'s personal information.', 'Trying to get around the platform\'s payment or safety features, or to access other people\'s accounts or the system without permission.']],
  ['7. Your content', ['You keep ownership of the posts, photos and messages you share. You allow Pasabuy to store and show them to other users so the service can work.', 'We may remove content that breaks these Terms or the law.']],
  ['8. Suspension and ending your account', ['We may warn, limit, suspend or close an account that breaks these Terms, puts others at risk, or is used for fraud. You can stop using Pasabuy at any time and ask us to delete your account.']],
  ['9. Liability', ['Pasabuy is provided "as is". To the extent the law allows, we are not responsible for the quality, legality or delivery of items, for what users say or do, or for losses that come from deals made between users. Nothing here limits rights you have under Philippine law that cannot be limited.']],
  ['10. Privacy Policy: what we collect', ['Account details: your name, username, and the email address or mobile number you signed up with.', 'Profile and activity: your photo, bio, location, posts, offers, messages, transactions and reviews.', 'Verification: if you choose to verify, the ID photos you upload and the details on them.', 'Technical data such as login times, used to keep the service secure.']],
  ['11. How we use and share your data', ['We use your data to run your account, show your profile and posts to other users, process transactions, send verification codes and notices, review verification requests, prevent fraud and keep the platform safe.', 'Other users can see your name, username, photo, bio, location and verification status. Your email, mobile number, password and ID photos are not shown to other users. ID photos are seen only by administrators who review verification.', 'We do not sell your personal data. We share it only with service providers that help us run Pasabuy (for example email and text message delivery), or when the law requires it.']],
  ['12. Your rights and how long we keep data', ['Under the Data Privacy Act of 2012 (Republic Act No. 10173) you may ask to access, correct or delete your personal data, object to how it is used, and complain to the National Privacy Commission.', 'We keep your data while your account is active and for as long as needed for security, disputes and legal duties. Verification codes are stored only as hashes and expire within minutes.']],
  ['13. Changes and contact', ['We may update these Terms and Privacy Policy. If a change is important, we will tell you in the app. Using Pasabuy after a change means you accept it.', 'For questions or privacy requests, contact the Pasabuy team through the app\'s report or support feature.']],
]

export default function Terms() {
  return (
    <div className="auth-wrap" style={{ alignItems: 'flex-start' }}>
      <div className="card border p-4 my-3" style={{ width: '100%', maxWidth: 760 }}>
        <h3 className="fw-bold text-center">Pasabuy <span className="text-warning">.</span></h3>
        <h5 className="text-center mb-1">Terms and Privacy Policy</h5>
        <p className="text-center text-secondary small mb-4">Last updated {UPDATED}</p>
        {SECTIONS.map(([title, paras]) => (
          <section key={title} className="mb-3">
            <h6 className="fw-bold">{title}</h6>
            {paras.map((t) => <p key={t} className="mb-2">{t}</p>)}
          </section>
        ))}
        <p className="text-center small mt-3 mb-0"><Link to="/register" className="text-secondary" aria-label="Back to sign up" title="Back to sign up"><svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></Link> · <Link to="/login">Log in</Link></p>
      </div>
    </div>
  )
}
