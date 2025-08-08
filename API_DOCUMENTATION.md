# API Documentation

This document outlines the API endpoints for the MightyADHD application.

## Authentication
Authentication is handled by Clerk. All API requests must include a valid JWT in the Authorization header.

## Profile

### Create User Profile
-   **Endpoint:** `POST /api/profile`
-   **Status:** Implemented ✅
-   **Description:** Creates a new user profile after they sign up. This should be called once.
-   **Request Body:**
    ```json
    {
      "fullName": "John Doe",
      "avatarUrl": "https://example.com/avatar.png"
    }
    ```
-   **Response Body (201 Created):**
    ```json
    {
      "id": "user_2abc123...",
      "full_name": "John Doe",
      "avatar_url": "https://example.com/avatar.png",
      "created_at": "2023-10-27T10:00:00Z"
    }
    ```

### Get User Profile
-   **Endpoint:** `GET /api/profile`
-   **Status:** Implemented ✅
-   **Description:** Retrieves the profile of the currently authenticated user.
-   **Request Body:** None
-   **Response Body (200 OK):**
    ```json
    {
      "id": "user_2abc123...",
      "full_name": "John Doe",
      "avatar_url": "https://example.com/avatar.png",
      "created_at": "2023-10-27T10:00:00Z"
    }
    ```

### Update User Profile
-   **Endpoint:** `PUT /api/profile`
-   **Status:** To Do 🔄
-   **Description:** Updates the profile of the currently authenticated user.
-   **Request Body:**
    ```json
    {
      "fullName": "Johnathan Doe",
      "avatarUrl": "https://example.com/new-avatar.png"
    }
    ```
-   **Response Body (200 OK):**
    ```json
    {
      "id": "user_2abc123...",
      "full_name": "Johnathan Doe",
      "avatar_url": "https://example.com/new-avatar.png",
      "created_at": "2023-10-27T10:00:00Z"
    }
    ```

## Task Management

### Fetch All User Tasks
-   **Endpoint:** `GET /api/tasks`
-   **Status:** Implemented ✅
-   **Description:** Fetches all tasks (and their subtasks) for the authenticated user.
-   **Request Body:** None
-   **Response Body (200 OK):**
    ```json
    [
      {
        "id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
        "user_id": "user_2abc123...",
        "title": "Finish report",
        "task_type": "scheduled",
        "due_date": "2023-10-28T17:00:00Z",
        "estimated_time": 120,
        "reminder_date": "2023-10-28T16:00:00Z",
        "tag": "Work",
        "notes": "Include the Q3 financial data.",
        "is_completed": false,
        "is_archived": false,
        "display_order": 1,
        "created_at": "2023-10-27T10:00:00Z",
        "subtasks": [
          {
            "id": "b2c3d4e5-f6a7-8901-2345-67890abcdef1",
            "task_id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
            "title": "Gather financial data",
            "estimated_time": 60,
            "is_completed": true,
            "created_at": "2023-10-27T10:05:00Z"
          }
        ]
      }
    ]
    ```

### Create New Task
-   **Endpoint:** `POST /api/tasks`
-   **Status:** Implemented ✅
-   **Description:** Creates a new task. Can optionally include new subtasks.
-   **Request Body:**
    ```json
    {
      "title": "Plan team offsite",
      "task_type": "anyday",
      "due_date": null,
      "estimated_time": 240,
      "reminder_date": null,
      "tag": "Team",
      "notes": "Coordinate with all team leads.",
      "subtasks": [
        { "title": "Draft agenda", "estimated_time": 60 },
        { "title": "Book venue", "estimated_time": 90 }
      ]
    }
    ```
-   **Response Body (201 Created):**
    *Returns the newly created task object, including the generated IDs and timestamps, similar to the `GET /api/tasks` response for a single task.*

### Update Existing Task
-   **Endpoint:** `PUT /api/tasks/[taskId]`
-   **Status:** Implemented 🔄
-   **Description:** Updates a specific task by its ID.
-   **Request Body:** *All fields are optional.*
    ```json
    {
      "title": "Finalize report for Q3",
      "is_completed": true
    }
    ```
-   **Response Body (200 OK):**
    *Returns the updated task object.*

### Delete Task
-   **Endpoint:** `DELETE /api/tasks/[taskId]`
-   **Status:** Implemented 🔄
-   **Description:** Deletes a specific task by its ID.
-   **Response:** `204 No Content`

### Reorder Tasks
-   **Endpoint:** `PATCH /api/tasks/reorder`
-   **Status:** Implemented 🔄
-   **Description:** Updates the `display_order` for multiple tasks.
-   **Request Body:**
    ```json
    [
      { "id": "a1b2c3d4-e5f6-7890-1234-567890abcdef", "display_order": 2 },
      { "id": "d4c3b2a1-f6e5-0987-4321-fedcba098765", "display_order": 1 }
    ]
    ```
-   **Response Body (200 OK):**
    ```json
    {
      "message": "Tasks reordered successfully"
    }
    ```

## Subtask Management

### Create New Subtask
-   **Endpoint:** `POST /api/tasks/[taskId]/subtasks`
-   **Status:** Implemented 🔄
-   **Description:** Creates a new subtask for an existing task.
-   **Request Body:**
    ```json
    {
      "title": "A new subtask",
      "estimated_time": 30
    }
    ```
-   **Response Body (201 Created):**
    *Returns the newly created subtask object.*
    ```json
    {
      "id": "c3d4e5f6-a7b8-9012-3456-7890abcdef12",
      "task_id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
      "title": "A new subtask",
      "estimated_time": 30,
      "is_completed": false,
      "created_at": "2023-10-27T11:00:00Z"
    }
    ```

### Update Subtask
-   **Endpoint:** `PUT /api/subtasks/[subtaskId]`
-   **Status:** Implemented 🔄
-   **Description:** Updates a specific subtask by its ID.
-   **Request Body:** *All fields are optional.*
    ```json
    {
      "title": "Updated subtask title",
      "is_completed": true
    }
    ```
-   **Response Body (200 OK):**
    *Returns the updated subtask object.*

### Delete Subtask
-   **Endpoint:** `DELETE /api/subtasks/[subtaskId]`
-   **Status:** Implemented 🔄
-   **Description:** Deletes a specific subtask by its ID.
-   **Response:** `204 No Content`

## AI-Powered Features

### Generate Subtasks
-   **Endpoint:** `POST /api/ai/generate-subtasks`
-   **Status:** Implemented 🔄
-   **Description:** Generates a list of subtasks for a given task title.
-   **Request Body:**
    ```json
    {
      "taskTitle": "Plan a vacation to Japan"
    }
    ```
-   **Response Body (200 OK):**
    ```json
    {
      "subtasks": [
        { "title": "Research flights and accommodation" },
        { "title": "Create a daily itinerary" },
        { "title": "Book Japan Rail Pass" }
      ]
    }
    ```

### Estimate Task Time
-   **Endpoint:** `POST /api/ai/estimate-time`
-   **Status:** Implemented 🔄
-   **Description:** Estimates the time required for a task and its subtasks.
-   **Request Body:**
    ```json
    {
      "taskTitle": "Write a blog post",
      "subtasks": [
        { "title": "Outline the post" },
        { "title": "Write the first draft" },
        { "title": "Proofread and edit" }
      ]
    }
    ```
-   **Response Body (200 OK):**
    ```json
    {
      "estimatedTime": 180 
    }
    ``` 