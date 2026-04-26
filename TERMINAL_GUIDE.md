# VPS Droplet Terminal Interface Guide

## Overview

The DigiWrapper platform provides a comprehensive web-based interface for users to manage and interact with their VPS droplets created on DigitalOcean.

## Features

### 1. **Sessions Management**

Users can view all their VPS sessions (droplets) with detailed information:

- **Session ID**: Unique identifier for the instance
- **Status**: Current state (requested, provisioning, ready, expiring, destroyed, failed)
- **Droplet IP**: The public IP address of the droplet
- **Region**: Data center location (e.g., blr1)
- **Size**: Instance size (e.g., s-1vcpu-1gb)
- **Time Remaining**: Countdown timer before session expiration
- **Created/Expires**: Timestamps of creation and expiration

### 2. **Terminal Access**

- **Web-Based Terminal**: Built with xterm.js and connected to backend via WebSocket
- **Real-Time Shell**: Keystrokes and output stream in real time through `/ws/terminal`
- **IP Display**: Shows the droplet's public IP address
- **SSH Connection Info**: Displays the SSH command for direct connection
- **DigitalOcean Link**: Open the droplet in the official DigitalOcean dashboard
- **Status Colors**: Visual indicators for session status

### 3. **Droplet Lifecycle Management**

- **Create New Droplet**: Provision a new VPS instance with a single click
- **Destroy Droplet**: Terminate instances when no longer needed
- **Auto-Expiration**: Droplets automatically expire based on configured TTL (Time To Live)

## User Interface Walkthrough

### Accessing the Terminal Interface

```
Navigate to: /droplets
```

### Main Dashboard

1. **Header Section**
   - Title: "VPS Droplets"
   - "New Droplet" button to create instances

2. **Sessions List**
   - Displays all active and inactive sessions
   - Shows real-time status updates
   - Color-coded badges for quick status identification
3. **Session Cards** (each shows):
   - Session number and current status
   - Droplet ID and IP address
   - Region and instance size
   - Time remaining before expiration
   - Action buttons (Open Terminal / Destroy)

### Terminal View

1. **Click "Open Terminal"** on any ready session
2. Terminal screen displays:
   - Welcome banner with session info
   - Connection instructions
   - Available commands (help, clear, exit, etc.)
   - Command prompt ($)

### Features in Terminal

- **Type Commands**: Enter commands in a live SSH shell (or mock shell when `DO_MOCK=true`)
- **Clear Screen**: Type `clear` to reset terminal
- **Help**: Type `help` to see available commands
- **Exit**: Type `exit` to close terminal
- **Backspace Support**: Edit commands as you type
- **Real-time Feedback**: See command outputs immediately

## API Endpoints

### Get All User Sessions

```
GET /api/vps/sessions
Authorization: Bearer <token>
```

Response:

```json
{
  "sessions": [
    {
      "id": 1,
      "status": "ready",
      "droplet_id": "123456",
      "droplet_ip": "192.0.2.1",
      "region": "blr1",
      "size": "s-1vcpu-1gb",
      "image": "ubuntu-24-04-x64",
      "created_at": "2024-01-01T12:00:00Z",
      "expires_at": "2024-01-01T13:00:00Z",
      "error_message": null
    }
  ]
}
```

### Create New Droplet

```
POST /api/vps
Authorization: Bearer <token>
Content-Type: application/json
```

Response:

```json
{
  "session": {
    "id": 1,
    "status": "requested",
    "droplet_id": null,
    "droplet_ip": null,
    "region": "blr1",
    "size": "s-1vcpu-1gb",
    "image": "ubuntu-24-04-x64",
    "created_at": "2024-01-01T12:00:00Z",
    "expires_at": "2024-01-01T13:00:00Z",
    "error_message": null
  }
}
```

### Get Active Session

```
GET /api/vps/active
Authorization: Bearer <token>
```

### Get Specific Session

```
GET /api/vps/:id
Authorization: Bearer <token>
```

### Destroy Droplet

```
DELETE /api/vps/:id
Authorization: Bearer <token>
```

## Session States

| State          | Description                                  |
| -------------- | -------------------------------------------- |
| `requested`    | User has requested a droplet (processing)    |
| `provisioning` | DigitalOcean is creating the droplet         |
| `ready`        | Droplet is active and ready to use           |
| `expiring`     | Droplet is in the process of being destroyed |
| `destroyed`    | Droplet has been terminated                  |
| `failed`       | Droplet creation failed                      |

## Configuration

### Backend (.env)

```
DO_API_TOKEN=<your-digitalocean-token>
DO_REGION=blr1
DO_SIZE=s-1vcpu-1gb
DO_IMAGE=ubuntu-24-04-x64
DO_SSH_KEYS=<comma-separated-do-key-ids-or-fingerprints>
DO_SSH_PRIVATE_KEY=<private-key-content-with-escaped-newlines>
DO_SSH_PRIVATE_KEY_PATH=<optional-path-to-private-key-file>
DO_SSH_USER=root
DO_SSH_PORT=22
DO_SSH_KEY_PASSPHRASE=<optional-passphrase>
VPS_TTL_MINUTES=60
DO_MOCK=true (set to false for production)
```

### Frontend (.env.local)

```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## Frontend Components

### `TerminalComponent`

- File: `components/terminal/terminal.tsx`
- Provides xterm.js-based terminal interface
- Handles user input and command processing
- Supports terminal resizing

### `SessionsList`

- File: `components/terminal/sessions-list.tsx`
- Displays all user sessions with status badges
- Auto-refreshes every 5 seconds
- Handles session deletion
- Shows time remaining for each session

### `DropletsPage`

- File: `app/droplets/page.tsx`
- Main page component
- Manages session selection
- Handles droplet creation
- Displays terminal or sessions list based on selection

## Development Notes

- Terminal uses xterm.js (v5.3.0) with FitAddon for responsive sizing
- Sessions auto-refresh every 5 seconds from the client
- WebSocket terminal endpoint is `/ws/terminal?token=<jwt>&sessionId=<id>`
- Real SSH integration is now handled through the backend WebSocket-to-SSH bridge
- Error handling includes user-friendly messages and recovery options
- Responsive design works on desktop and tablet devices

## Future Enhancements

1. **Real SSH Integration**: Connect through secure WebSocket proxy
2. **File Transfer**: Support SCP/SFTP through web interface
3. **Session Recording**: Record terminal sessions for auditing
4. **Multi-Tab Support**: Work with multiple terminals simultaneously
5. **Command History**: Persistent command history across sessions
6. **Keyboard Shortcuts**: Custom shortcuts for common operations
