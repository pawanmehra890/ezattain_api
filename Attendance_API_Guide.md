# Attendance/Clock-In API Guide

## 📋 Overview

The Attendance API allows you to store and retrieve staff clock-in/attendance records. It supports both single record creation and bulk import.

## 🔗 API Endpoints

All endpoints are prefixed with `/api/attendance`

### 1. Create Single Attendance Record

```bash
POST /api/attendance
```

**Request Body:**
```json
{
  "id": 1247256435,
  "staffId": 598386,
  "staffNumber": "609",
  "enrollId": 609,
  "staffName": "Kinda",
  "type": 0,
  "arriveTimeStr": "2025-12-24 07:03:07",
  "series": "AYTL18501451",
  "mode": 1,
  "inout": 0,
  "event": 0,
  "customerId": 9085,
  "temperature": 0,
  "deptId": 28581,
  "deptName": "Client"
}
```

---

### 2. Bulk Create/Sync Attendance Records

```bash
POST /api/attendance/bulk
```

**Request Body:**
```json
{
  "rows": [
    {
      "id": 1247256435,
      "staffId": 598386,
      "staffNumber": "609",
      "enrollId": 609,
      "staffName": "Kinda",
      "arriveTimeStr": "2025-12-24 07:03:07",
      "customerId": 9085,
      "deptId": 28581,
      "deptName": "Client"
    },
    {
      "id": 1247256474,
      "staffId": 598386,
      "staffNumber": "609",
      "enrollId": 609,
      "staffName": "Kinda",
      "arriveTimeStr": "2025-12-24 07:03:12",
      "customerId": 9085,
      "deptId": 28581,
      "deptName": "Client"
    }
  ]
}
```

---

### 3. Sync from External API Format

```bash
POST /api/attendance/sync
```

**Request Body (exact format from your API):**
```json
{
  "result": 200,
  "errCode": 0,
  "msg": "",
  "data": {
    "total": 66,
    "rows": [
      {
        "id": 1247256435,
        "staffId": 598386,
        "staffNumber": "609",
        "enrollId": 609,
        "staffName": "Kinda",
        "type": 0,
        "arriveTimeStr": "2025-12-24 07:03:07",
        "series": "AYTL18501451",
        "mode": 1,
        "inout": 0,
        "event": 0,
        "customerId": 9085,
        "temperature": 0,
        "deptId": 28581,
        "deptName": "Client"
      }
    ]
  }
}
```

---

### 4. Get All Attendance Records (with pagination)

```bash
GET /api/attendance?page=1&limit=10
```

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Records per page (default: 10)

**Response:**
```json
{
  "statusCode": 200,
  "message": "Success",
  "data": {
    "total": 66,
    "rows": [...]
  }
}
```

---

### 5. Get Attendance by Staff ID

```bash
GET /api/attendance/staff/:staffId
```

**Example:**
```bash
GET /api/attendance/staff/598386
```

---

### 6. Get Attendance by Staff Number

```bash
GET /api/attendance/staff-number/:staffNumber
```

**Example:**
```bash
GET /api/attendance/staff-number/609
```

---

### 7. Get Attendance by Customer ID

```bash
GET /api/attendance/customer/:customerId
```

**Example:**
```bash
GET /api/attendance/customer/9085
```

---

### 8. Get Attendance by Date Range

```bash
GET /api/attendance/date-range?startDate=2025-12-24&endDate=2025-12-25
```

**Query Parameters:**
- `startDate`: Start date (format: YYYY-MM-DD or YYYY-MM-DD HH:mm:ss)
- `endDate`: End date (format: YYYY-MM-DD or YYYY-MM-DD HH:mm:ss)

---

## 📝 cURL Examples

### Sync Attendance Data

```bash
curl -X POST http://13.205.54.2/api/attendance/sync \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "result": 200,
    "errCode": 0,
    "msg": "",
    "data": {
      "total": 66,
      "rows": [
        {
          "id": 1247256435,
          "staffId": 598386,
          "staffNumber": "609",
          "enrollId": 609,
          "staffName": "Kinda",
          "arriveTimeStr": "2025-12-24 07:03:07",
          "customerId": 9085,
          "deptId": 28581,
          "deptName": "Client"
        }
      ]
    }
  }'
```

### Get All Attendance

```bash
curl -X GET "http://13.205.54.2/api/attendance?page=1&limit=10" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Get by Staff ID

```bash
curl -X GET http://13.205.54.2/api/attendance/staff/598386 \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## 🔑 Authentication

All endpoints require JWT token in the Authorization header:
```
Authorization: Bearer YOUR_ACCESS_TOKEN
```

---

## 📊 Data Fields

### Required Fields:
- `id` (number)
- `staffId` (number)
- `staffNumber` (string)
- `enrollId` (number)
- `staffName` (string)

### Optional Fields:
- `type`, `mode`, `inout`, `event` (numbers)
- `arriveTime`, `arriveTimeStr` (strings)
- `series`, `checkpointId`, `longitude`, `latitude`, `address`, `remark` (strings)
- `customerId`, `deptId` (numbers)
- `deptName`, `logimage`, `temperatureFah` (strings)
- `temperature` (number)

---

## 🔄 Behavior

- **Duplicate Handling**: If a record with the same `id` exists, it will be **updated** instead of creating a new one
- **Bulk Operations**: The bulk endpoint processes all records and returns counts of created/updated records
- **Sorting**: All GET endpoints sort by `arriveTimeStr` in descending order (newest first)

