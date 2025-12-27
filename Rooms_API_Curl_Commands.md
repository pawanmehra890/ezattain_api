# Rooms API - cURL Commands

## 🔑 Step 1: Login First (Get Token)

```bash
# Login to get JWT token
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@gmail.com",
    "password": "password"
  }'
```

**Response:**
```json
{
  "statusCode": 200,
  "message": "Success",
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "email": "admin@gmail.com",
      "role": "admin"
    }
  }
}
```

**Save the token:**
```bash
export TOKEN="your_access_token_here"
```

---

## 📤 Rooms API Endpoints

### 1. Upload Excel File (Base64)

```bash
curl -X POST http://localhost:3000/rooms/upload-excel \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "file": "UEsDBBQAAAAIAF..."
  }'
```

**One-line version:**
```bash
curl -X POST http://localhost:3000/rooms/upload-excel -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d '{"file":"BASE64_STRING_HERE"}'
```

---

### 2. Create Room (Manual)

```bash
curl -X POST http://localhost:3000/rooms \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "roomNumber": "101",
    "floor": 1
  }'
```

**One-line version:**
```bash
curl -X POST http://localhost:3000/rooms -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d '{"roomNumber":"101","floor":1}'
```

---

### 3. Get All Rooms

```bash
curl -X GET http://localhost:3000/rooms \
  -H "Authorization: Bearer $TOKEN"
```

**One-line version:**
```bash
curl -X GET http://localhost:3000/rooms -H "Authorization: Bearer $TOKEN"
```

**With pretty JSON (if you have jq):**
```bash
curl -X GET http://localhost:3000/rooms \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

### 4. Get Room by Room Number

```bash
curl -X GET http://localhost:3000/rooms/room-number/101 \
  -H "Authorization: Bearer $TOKEN"
```

**One-line version:**
```bash
curl -X GET http://localhost:3000/rooms/room-number/101 -H "Authorization: Bearer $TOKEN"
```

---

### 5. Update Room

```bash
curl -X PATCH http://localhost:3000/rooms/ROOM_ID_HERE \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "floor": 2
  }'
```

**Example with actual ID:**
```bash
curl -X PATCH http://localhost:3000/rooms/67890abcdef1234567890123 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"floor": 2}'
```

---

### 6. Delete Room

```bash
curl -X DELETE http://localhost:3000/rooms/ROOM_ID_HERE \
  -H "Authorization: Bearer $TOKEN"
```

**Example with actual ID:**
```bash
curl -X DELETE http://localhost:3000/rooms/67890abcdef1234567890123 \
  -H "Authorization: Bearer $TOKEN"
```

**Expected Response:**
```json
{
  "statusCode": 200,
  "message": "Success",
  "data": {
    "status": "success",
    "message": "Room 101 deleted successfully"
  }
}
```

---

## 📋 Complete Example Workflow

```bash
# 1. Login and save token
TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@gmail.com","password":"password"}' | jq -r '.data.access_token')

echo "Token: $TOKEN"

# 2. Create a room
curl -X POST http://localhost:3000/rooms \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"roomNumber":"101","floor":1}'

# 3. Get all rooms
curl -X GET http://localhost:3000/rooms \
  -H "Authorization: Bearer $TOKEN" | jq .

# 4. Get specific room
curl -X GET http://localhost:3000/rooms/room-number/101 \
  -H "Authorization: Bearer $TOKEN" | jq .

# 5. Update room (replace ROOM_ID with actual ID from step 3)
curl -X PATCH http://localhost:3000/rooms/ROOM_ID \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"floor": 2}'

# 6. Delete room (replace ROOM_ID with actual ID)
curl -X DELETE http://localhost:3000/rooms/ROOM_ID \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## 📝 Notes

- **All endpoints require JWT token** (except login)
- **Room Number is unique** - if exists, updates; if not, creates
- **Required fields:** `roomNumber` (string), `floor` (number)
- **Delete returns:** `{ status: "success", message: "..." }`
- **Excel format:** Columns should be "Room Number" and "Floor"

---

## 🔧 Troubleshooting

**If you get 401 Unauthorized:**
- Make sure you're using a valid token
- Token expires after 24 hours
- Login again to get a new token

**If you get 404 Not Found:**
- Check the room ID is correct
- Make sure the room exists in the database

**If Excel upload fails:**
- Make sure the Base64 string is complete
- Check Excel has "Room Number" and "Floor" columns
- Verify the file is a valid Excel file


