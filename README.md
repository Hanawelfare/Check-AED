# ระบบตรวจสอบเครื่อง AED (AED Inspection System)

เว็บแอปพลิเคชันสำหรับบันทึกผลการตรวจสอบเครื่อง AED ประจำวัน โดยอ้างอิงแนวคำถามจาก Google Form เดิม พร้อมส่งข้อความแจ้งเตือนเข้า **Telegram** ทันทีเมื่อบันทึก

## โครงสร้างไฟล์

- [index.html](file:///C:/Users/MIS/.gemini/antigravity/scratch/aed-inspection-system/index.html) — หน้าเว็บหลัก (แบบฟอร์มตรวจสอบ + สรุปและประวัติการตรวจ + หน้าต่างตั้งค่า)
- [styles.css](file:///C:/Users/MIS/.gemini/antigravity/scratch/aed-inspection-system/styles.css) — สไตล์ Responsive รองรับทั้งมือถือและคอมพิวเตอร์
- [app.js](file:///C:/Users/MIS/.gemini/antigravity/scratch/aed-inspection-system/app.js) — ระบบบันทึกข้อมูล, ส่งแจ้งเตือน Telegram API, ค้นหา/กรองประวัติ และส่งออก CSV
- [google-apps-script/Code.gs](file:///C:/Users/MIS/.gemini/antigravity/scratch/aed-inspection-system/google-apps-script/Code.gs) — โค้ด Google Apps Script (สำหรับใช้กับ Google Form หรือใช้เป็น Web App เพื่อบันทึกลง Google Sheets เพิ่มเติม)

## คำถามในแบบฟอร์ม

1. **ชื่อเจ้าหน้าที่ที่เช็คเครื่อง AED** (บังคับ) — มีรายชื่อเจ้าหน้าที่ทั้ง 9 ท่านจากแบบฟอร์มเดิม พร้อมตัวเลือก **อื่นๆ (ระบุชื่อ)**
2. **เครื่องหมายที่ระบุหน้าเครื่อง AED** (บังคับ) — เลือกระหว่าง **เครื่องหมายเช็คถูก** (ปกติ / พร้อมใช้งาน) หรือ **เครื่องหมายกากบาท** (ผิดปกติ / ต้องตรวจสอบ)
3. **ข้อมูลประกอบเพิ่มเติม** (ไม่บังคับ) — จุดติดตั้งเครื่อง AED, วัน-เวลาที่ตรวจ, รายการตรวจย่อย (แบตเตอรี่, แผ่นแปะ Pads, อุปกรณ์เสริม) และหมายเหตุ

## วิธีใช้งาน

1. เปิดไฟล์ `index.html` ด้วยเบราว์เซอร์ (เช่น Google Chrome หรือ Microsoft Edge) หรืออัปโหลดขึ้นเว็บโฮสติ้ง/GitHub Pages เพื่อสร้าง QR Code แปะไว้ที่ตู้ AED
2. ค่า Telegram Bot Token และ Chat ID ถูกตั้งค่าเริ่มต้นไว้ให้แล้วตามโค้ดของคุณ (สามารถแก้ไข/ทดสอบได้ที่ปุ่ม **ตั้งค่า** มุมขวาบน)
3. เลือกชื่อเจ้าหน้าที่ -> เลือกเครื่องหมายหน้าเครื่อง AED -> กด **บันทึกและส่ง Telegram**
4. ดูประวัติย้อนหลังและกด **ส่งออก CSV** เพื่อนำไปเปิดใน Excel ได้ทันที

## (ตัวเลือกเสริม) เชื่อมต่อ Google Sheets ด้วย Google Apps Script

หากต้องการให้บันทึกสำเนาข้อมูลขึ้น Google Sheets ด้วย (นอกเหนือจากในเครื่องและ Telegram):
1. สร้าง Google Sheet ใหม่ -> เมนู **Extensions** -> **Apps Script**
2. นำโค้ดจาก `google-apps-script/Code.gs` ไปวางและบันทึก
3. กด **Deploy** -> **New deployment** -> เลือกประเภท **Web app** -> ตั้งค่า Who has access เป็น **Anyone**
4. นำ URL (`/exec`) ที่ได้ไปใส่ในหน้าต่าง **ตั้งค่า** ของเว็บแอปช่อง *Google Apps Script Web App URL*

