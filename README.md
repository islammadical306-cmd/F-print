# ইসলাম মেডিকেল এন্ড ই-সেন্টার — Print Counter Web App

## চালানোর নিয়ম
1. Node.js 20+ ইনস্টল করুন।
2. এই ফোল্ডারে টার্মিনাল খুলে `npm install` চালান।
3. `npm run dev` চালান।
4. ব্রাউজারে দেখানো লোকাল URL খুলুন।
5. প্রোডাকশন বিল্ড: `npm run build`।

## বর্তমানে কার্যকর
- Responsive বাংলা dashboard ও টুল ক্যাটালগ।
- PDF merge (PDF + image), split, rotate, page delete, page numbering, watermark.
- Image to PDF, basic image resize/re-encode, grayscale photocopy effect, basic contrast enhancement.
- Browser-local processing: নির্বাচিত ফাইল সার্ভারে আপলোড হয় না।

## গুরুত্বপূর্ণ সীমাবদ্ধতা
এটি runnable frontend MVP, সম্পূর্ণ production shop system নয়। অর্ডার কিউ, লাইভ customer upload, sound notification, QR publishing, accounts, role-based login, analytics, cloud sync, offline PWA caching, admin policy, audit logs ও real-time database-এর জন্য backend/API এবং deployment config যোগ করতে হবে। AI background removal, AI document edge detection, true photo enhancement, DOCX fidelity conversion, passport-country validation, signature cleanup এবং advanced compression-এ নির্দিষ্ট AI/wasm processing integration প্রয়োজন; UI-তে দেখানো সব টুল এখনো বাস্তবায়িত নয়। এগুলোকে সক্রিয় বলে দাবি করা হয়নি।
