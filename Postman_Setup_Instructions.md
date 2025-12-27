# Postman Collection Setup Instructions

## 📥 How to Import

1. Open Postman
2. Click **Import** button (top left)
3. Select **File** tab
4. Choose `ShelterApp_API.postman_collection.json`
5. Click **Import**

## 🔧 Environment Variables

The collection uses these variables:

- `base_url` - Default: `http://localhost:3000`
- `access_token` - Auto-saved after login (no need to set manually)

### To Set Environment Variables:

1. Click **Environments** (left sidebar)
2. Create new environment or use **Globals**
3. Add variable:
   - Variable: `base_url`
   - Initial Value: `http://localhost:3000`
   - Current Value: `http://localhost:3000`

## 🚀 How to Use

### Step 1: Login First
1. Go to **Auth → Admin Login**
2. Click **Send**
3. Token will be automatically saved to `access_token` variable

### Step 2: Use Protected Endpoints
All other endpoints will automatically use the saved token.

## 📋 Available Endpoints

### Auth
- **Admin Login** - Get JWT token

### Clients
- **Upload Excel File (Base64)** - Upload Excel, auto-create/update by phone
- **Create Client** - Create single client
- **Get All Clients** - List all clients
- **Get Client by Phone** - Find by phone number
- **Update Client** - Update by ID
- **Delete Client** - Delete by ID

## 📝 Notes

- All clients endpoints require JWT token (auto-added from login)
- Excel upload expects Base64 encoded file
- Phone number is unique - existing phones will update, new phones will create
- Replace `CLIENT_ID_HERE` in Update/Delete requests with actual MongoDB ID

## 🔑 Default Credentials

- Email: `admin@gmail.com`
- Password: `password`







