document.addEventListener('DOMContentLoaded', () => {
    const loginContainer = document.getElementById('login-container');
    const chatContainer = document.getElementById('chat-container');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const registerUsernameInput = document.getElementById('register-username');
    const registerPasswordInput = document.getElementById('register-password');
    const usersList = document.getElementById('users-list');
    const groupsList = document.getElementById('groups-list');
    const messages = document.getElementById('messages');
    const form = document.getElementById('form');
    const input = document.getElementById('input');
    const chatPartner = document.getElementById('chat-partner');


    let token = localStorage.getItem('token');
    let socket;
    let selectedUserId = null;
    let selectedGroupId = null;
    let onlineUsers = {};

    if (token) {
        loginContainer.style.display = 'none';
        chatContainer.style.display = 'flex';
        connectSocket();
    }

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = usernameInput.value;
        const password = passwordInput.value;

        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });

        if (res.ok) {
            const data = await res.json();
            token = data.token;
            localStorage.setItem('token', token);
            loginContainer.style.display = 'none';
            chatContainer.style.display = 'flex';
            connectSocket();
        } else {
            alert('Invalid username or password');
        }
    });

    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = registerUsernameInput.value;
        const password = registerPasswordInput.value;

        const res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });

        if (res.status === 201) {
            const data = await res.json();
            token = data.token;
            localStorage.setItem('token', token);
            loginContainer.style.display = 'none';
            chatContainer.style.display = 'flex';
            connectSocket();
        } else {
            const data = await res.json();
            alert(data.message);
        }
    });

    function connectSocket() {
        socket = io({
            auth: { token }
        });

        socket.on('connect', () => {
            console.log('connected to server');
            fetchAllUsers();
            fetchGroups();
        });

        socket.on('user online', ({ userId }) => {
            onlineUsers[userId] = true;
            updateUserStatus(userId, true);
        });

        socket.on('user offline', ({ userId }) => {
            delete onlineUsers[userId];
            updateUserStatus(userId, false);
        });

        socket.on('private message', ({ _id, from, content }) => {
            if (selectedUserId === from) {
                const item = document.createElement('li');
                item.textContent = content;
                item.dataset.id = _id;
                messages.appendChild(item);
                window.scrollTo(0, document.body.scrollHeight);
            }
            socket.emit('message delivered', { messageId: _id });
        });

        socket.on('group message', ({ _id, from, group, content }) => {
            if (selectedGroupId === group) {
                const item = document.createElement('li');
                item.textContent = content;
                item.dataset.id = _id;
                messages.appendChild(item);
                window.scrollTo(0, document.body.scrollHeight);
            }
            // In group chat, we can consider it delivered when it reaches the client.
            // For simplicity, we will not send delivered ack for group messages.
        });

        socket.on('message status updated', ({ messageId, status }) => {
            const messageElement = document.querySelector(`li[data-id="${messageId}"]`);
            if (messageElement) {
                // You can update the UI to show the status, e.g., add a checkmark.
                console.log(`Message ${messageId} status updated to ${status}`);
                let statusSpan = messageElement.querySelector('.status');
                if (!statusSpan) {
                    statusSpan = document.createElement('span');
                    statusSpan.className = 'status';
                    messageElement.appendChild(statusSpan);
                }
                statusSpan.textContent = ` (${status})`;
            }
        });
    }

    async function fetchAllUsers() {
        const res = await fetch('/api/users', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const users = await res.json();
        usersList.innerHTML = '<h2>Users</h2>';
        users.forEach(user => {
            const userElement = document.createElement('div');
            userElement.id = `user-${user._id}`;
            userElement.className = 'user';
            const statusIndicator = document.createElement('span');
            statusIndicator.className = onlineUsers[user._id] ? 'online-indicator' : 'offline-indicator';
            userElement.appendChild(statusIndicator);
            const usernameSpan = document.createElement('span');
            usernameSpan.textContent = user.username;
            userElement.appendChild(usernameSpan);
            userElement.addEventListener('click', () => {
                selectedUserId = user._id;
                selectedGroupId = null;
                messages.innerHTML = '';
                chatPartner.textContent = `Chat with ${user.username}`;
                socket.emit('messages read', { userId: selectedUserId });
            });
            usersList.appendChild(userElement);
        });
    }

    async function fetchGroups() {
        const res = await fetch('/api/groups', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const groups = await res.json();
        groupsList.innerHTML = '<h2>Groups</h2>';
        groups.forEach(group => {
            const groupElement = document.createElement('div');
            groupElement.id = `group-${group._id}`;
            groupElement.className = 'group';
            groupElement.textContent = group.name;
            groupElement.addEventListener('click', () => {
                selectedGroupId = group._id;
                selectedUserId = null;
                messages.innerHTML = '';
                chatPartner.textContent = `Chat in ${group.name}`;
                socket.emit('messages read', { groupId: selectedGroupId });
            });
            groupsList.appendChild(groupElement);
        });
    }

    function updateUserStatus(userId, isOnline) {
        const userElement = document.getElementById(`user-${userId}`);
        if (userElement) {
            const indicator = userElement.querySelector('span');
            indicator.className = isOnline ? 'online-indicator' : 'offline-indicator';
        }
    }

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (input.value) {
            if (selectedUserId) {
                socket.emit('private message', { to: selectedUserId, content: input.value });
                const item = document.createElement('li');
                item.textContent = input.value;
                messages.appendChild(item);
                window.scrollTo(0, document.body.scrollHeight);
            } else if (selectedGroupId) {
                socket.emit('group message', { groupId: selectedGroupId, content: input.value });
                 const item = document.createElement('li');
                item.textContent = input.value;
                messages.appendChild(item);
                window.scrollTo(0, document.body.scrollHeight);
            }
            input.value = '';
        }
    });
});
