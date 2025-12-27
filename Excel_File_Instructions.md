# Excel File Format Guide

## 📁 Sample File Created

**File:** `sample_clients.xlsx`  
**Location:** `/backend/sample_clients.xlsx`

## 📋 Excel Column Format

Your Excel file should have these columns (in this order):

| Column Name | Required | Description |
|------------|----------|-------------|
| First Name | ✅ Yes | Client's first name |
| Last Name | ✅ Yes | Client's last name |
| Phone | ✅ Yes | Phone number (unique identifier) |
| Email | ❌ Optional | Email address |
| CARES ID | ❌ Optional | CARES identification number |
| Language | ❌ Optional | Preferred language |
| Country | ❌ Optional | Country of origin |
| Bed Number | ❌ Optional | Assigned bed number |
| Assign Machine | ❌ Optional | Machine assignment |
| Status | ❌ Optional | Status (default: "Checked In") |

## 🔄 How to Convert Excel to Base64

### Method 1: Using the Script
```bash
cd backend
node convert-excel-to-base64.js
```

### Method 2: Using Online Tool
1. Go to https://base64.guru/converter/encode/excel
2. Upload your Excel file
3. Copy the Base64 string

### Method 3: Using Node.js
```javascript
const fs = require('fs');
const base64 = fs.readFileSync('sample_clients.xlsx').toString('base64');
console.log(base64);
```

## 📤 API Request Format

```json
{
  "file": "UEsDBBQAAAAIAF..."
}
```

## ✅ Sample Data Included

The `sample_clients.xlsx` file contains 5 sample clients:
- John Doe (Phone: 1234567890)
- Jane Smith (Phone: 0987654321)
- Michael Johnson (Phone: 5551234567)
- Maria Garcia (Phone: 5559876543)
- David Williams (Phone: 5555555555)

## 🔍 Important Notes

1. **Phone Number is Unique**: If a phone number already exists, the client will be **updated**. If not, a new client will be **created**.

2. **Required Fields**: First Name, Last Name, and Phone are required. All other fields are optional.

3. **Column Name Variations**: The API accepts multiple column name formats:
   - `First Name`, `firstName`, `first_name`
   - `Last Name`, `lastName`, `last_name`
   - `Phone`, `phone`, `phoneNumber`, `phone_number`
   - And similar for other fields

4. **Status Default**: If Status is not provided, it defaults to "Checked In"

## 🧪 Testing

1. Convert Excel to Base64
2. Use Postman or curl to upload:
   ```bash
   curl -X POST http://localhost:3000/clients/upload-excel \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer YOUR_TOKEN" \
     -d '{"file":"BASE64_STRING_HERE"}'
   ```

3. Response will show:
   ```json
   {
     "statusCode": 200,
     "message": "Success",
     "data": {
       "message": "Excel file processed successfully",
       "results": {
         "created": 3,
         "updated": 2,
         "errors": []
       }
     }
   }
   ```







