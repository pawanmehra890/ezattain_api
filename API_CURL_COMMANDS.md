# API Curl Commands - Created/Updated Today

## Base URL
```
http://localhost:3003/api
```

## Authentication
All APIs require authentication. Replace `YOUR_JWT_TOKEN` with your actual JWT token in the Authorization header.

---

## 1. Attendance API - Enhanced with All Filters

### 1.1 Get All Attendance (Basic)
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.2 Get Attendance with Date Range
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&startdate=2025-12-30&enddate=2026-01-06" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.3 Get Attendance with Machine Type Filter
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&machinetype=entry" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.4 Get Attendance with Machine For Filter (NEW)
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&machinefor=client" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.5 Get Attendance with Enroll ID Filter (NEW)
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&enrollId=609" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.6 Get Attendance with Client Name Filter (NEW)
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&clientName=Kinda" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.7 Get Attendance with Check In/Out Filter (NEW)
```bash
# Get only arrivals (checkIn=true)
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&checkIn=true" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"

# Get only departures (checkIn=false)
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&checkIn=false" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.8 Get Attendance with Series Filter (NEW)
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&series=AYTL18501451" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.9 Get Attendance with Bed Number Filter (NEW)
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&bedNumber=101" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.10 Get Attendance with Multiple Filters Combined
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&startdate=2025-12-30&enddate=2026-01-06&machinefor=client&bedNumber=101&checkIn=true" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 1.11 Get Attendance with All Filters
```bash
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=15&startdate=2025-12-30&enddate=2026-01-06&machinetype=entry&machinefor=client&enrollId=609&clientName=Kinda&checkIn=true&series=AYTL18501451&bedNumber=101" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

---

## 2. Rooms API - Get All Bedrooms (NEW)

### 2.1 Get All Bedrooms
```bash
curl -X GET "http://localhost:3003/api/rooms/beds" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### Response Example:
```json
{
  "total": 50,
  "occupied": 30,
  "available": 15,
  "inactive": 5,
  "bedrooms": [
    {
      "bedId": "roomId_bedNumber",
      "roomId": "room_id",
      "roomNumber": "101",
      "floor": 1,
      "bedNumber": "1",
      "isActive": true,
      "assignedUserId": 609,
      "status": "occupied"
    }
  ]
}
```

---

## 3. Other Existing Attendance Endpoints

### 3.1 Get Attendance by Staff ID
```bash
curl -X GET "http://localhost:3003/api/attendance/staff/598386" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 3.2 Get Attendance by Staff Number
```bash
curl -X GET "http://localhost:3003/api/attendance/staff-number/609" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 3.3 Get Attendance by Customer ID
```bash
curl -X GET "http://localhost:3003/api/attendance/customer/9085" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 3.4 Get Attendance by Date Range
```bash
curl -X GET "http://localhost:3003/api/attendance/date-range?startDate=2025-12-30&endDate=2026-01-06" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

### 3.5 Get Attendance Report
```bash
curl -X GET "http://localhost:3003/api/attendance/report?page=1&limit=50&startdate=2025-12-30&enddate=2026-01-06&enrollId=609&clientName=Kinda&machinetype=entry&checkIn=true&series=AYTL18501451" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

---

## Notes:

1. **Date Format**: All dates should be in `YYYY-MM-DD` format (e.g., `2026-01-06`)
2. **Authentication**: Replace `YOUR_JWT_TOKEN` with your actual JWT token
3. **Pagination**: Default page is 1, default limit is 10
4. **Filter Combinations**: All filters can be combined together
5. **Shelter Filtering**: Attendance is automatically filtered by the shelter from the JWT token
6. **Bed Number Filter**: Filters attendance by clients/staff assigned to beds with the specified bed number
7. **Machine For Filter**: Filters by device's `machineFor` field (e.g., "client", "staff", "visitor")
8. **Check In Filter**: 
   - `checkIn=true` returns arrivals (inout=0)
   - `checkIn=false` returns departures (inout=1)

---

## Quick Test Commands (Replace YOUR_JWT_TOKEN):

```bash
# Test basic attendance
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=10" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Test with date range
curl -X GET "http://localhost:3003/api/attendance?page=1&limit=10&startdate=2026-01-01&enddate=2026-01-31" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Test bedrooms API
curl -X GET "http://localhost:3003/api/rooms/beds" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## Clients API - Get Clients with Assigned Beds

### Get Clients with Assigned Beds
Returns a list of all clients who currently have beds assigned to them.

**For Admin Users**: Returns all clients with assigned beds across all shelters.
**For Shelter/Staff Users**: Returns only clients from their shelter with assigned beds.

```bash
curl -X GET "http://localhost:3003/api/clients/with-beds" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json"
```

**Response Example:**
```json
[
  {
    "_id": "69629ffa63ad074dbfde7cf2",
    "fullName": "John Doe",
    "email": "john@example.com",
    "phone": "1234567890",
    "shelterId": "69550a1460957ca713897f69",
    "enrollId": 767676,
    "bed": {
      "roomId": "69550a1460957ca713897f70",
      "roomNumber": "101",
      "bedNumber": "1",
      "floor": 1,
      "shelterId": "69550a1460957ca713897f69"
    }
  }
]
```

**Note**: This endpoint automatically creates bed assignment history records when beds are assigned via:
- `POST /api/rooms/:roomId/beds/:bedNumber/assign` (manual assignment)
- `POST /api/check-in-check-out/check-in` (check-in assignment)
