# Finance Tracker

เว็บบันทึกรายรับ รายจ่าย และการลงทุน ล็อกอินด้วย Google และซิงก์ทุกเครื่องที่ใช้บัญชีเดียวกัน
ดูตัวอย่างได้ก่อนตั้งค่า โดยเปิดลิงก์เว็บแล้วเติม `?demo` ต่อท้าย

## ตั้งค่าครั้งแรก

### 1. สร้างโปรเจกต์ Firebase
1. เปิด https://console.firebase.google.com แล้วกด Add project ตั้งชื่ออะไรก็ได้ (Google Analytics ไม่ต้องเปิด)
2. ในหน้าโปรเจกต์ เพิ่มแอปแบบ **Web** (ไอคอน `</>`) ไม่ต้องติ๊ก Firebase Hosting
3. จะได้ `firebaseConfig` คัดลอก `apiKey`, `authDomain`, `projectId`, `appId` ไปใส่ใน `config.js`

ค่าพวกนี้เปิดเผยได้ ไม่ใช่รหัสผ่าน สิ่งที่กันข้อมูลคือกฎในข้อ 3

### 2. เปิดล็อกอิน Google
1. เมนู Authentication > แท็บ Sign-in method > เปิด **Google** แล้ว Save
2. Authentication > Settings > Authorized domains > เพิ่ม `miwegonn.github.io`

### 3. สร้างฐานข้อมูล
1. เมนู Firestore > Create database > เลือก Standard edition
2. Location เลือก `asia-southeast1` (Singapore) เปลี่ยนทีหลังไม่ได้
3. เลือก **Production mode**
4. แท็บ Rules ลบของเดิมออก วางเนื้อหาในไฟล์ `firestore.rules` ทั้งหมด แล้วกด Publish (เฉพาะตอนตั้งค่าครั้งแรก ห้ามวางทับกฎที่ใช้อยู่ เพราะของจริงมีรายชื่ออีเมลที่อนุญาต ซึ่งไม่ได้ใส่ไว้ในไฟล์นี้)

### 4. อัปขึ้น GitHub
1. สร้าง repo ชื่อ `finance-tracker` แบบ public
2. ลากไฟล์ทั้งหมดในนี้ไปวางที่หน้า Upload files แล้ว Commit
3. Settings > Pages > Deploy from a branch > `main` / `(root)` > Save
4. รอสักครู่ แล้วเปิด https://miwegonn.github.io/finance-tracker/

## ไว้หน้าจอมือถือ
- iPhone: เปิดลิงก์ใน Safari > Share > Add to Home Screen
- Android: เปิดใน Chrome > ⋮ > Add to Home screen

## ปุ่มลัด
แต่ละบัญชีตั้งปุ่มลัดในหน้า Add ของตัวเองได้ที่ Settings > Shortcuts

## ลบผิด
รายการที่ลบจะอยู่ที่ Settings > Trash 30 วัน กด Restore เพื่อกู้คืน

## Widget บน iPhone
Settings > iPhone widget > Turn on จะส่งเฉพาะยอดรวมของเดือนและ Capital ไปที่ลิงก์ลับ (`users/{uid}/pub/{key}`) ใครมีลิงก์จะเห็นยอดรวม แต่ไม่เห็นรายการ กด Turn off เพื่อยกเลิกลิงก์

## ไฟล์
`index.html` `app.css` `app.js` หน้าเว็บ, `store.js` ล็อกอินและฐานข้อมูล, `importer.js` อ่านไฟล์ backup, `sw.js` ใช้ออฟไลน์, `libs.js` Firebase SDK 13.5.1 กับ fflate, `*.woff2` Figtree และ Anuphan (OFL)
