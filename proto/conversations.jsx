import React, { useState, useEffect, useRef } from 'react';
import { Send, Paperclip, Search, UserCircle, LogOut, MessageSquarePlus, X, Phone, Video, MoreVertical, Smile, Lock, Check, CheckCheck } from 'lucide-react';

const Conversations = () => {
  const [currentUser, setCurrentUser] = useState(null);
  const [activeContact, setActiveContact] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [availableUsers, setAvailableUsers] = useState([]);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    loadCurrentUser();
  }, []);

  useEffect(() => {
    let interval;
    if (activeContact) {
      loadMessages();
      interval = setInterval(loadMessages, 2000);
    }
    return () => clearInterval(interval);
  }, [activeContact]);

  const loadCurrentUser = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/user', {
        credentials: 'include'
      });
      if (response.ok) {
        const user = await response.json();
        setCurrentUser(user);
        loadConversations();
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  };

  const loadConversations = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/conversations', {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setConversations(data);
      }
    } catch (error) {
      console.error('Error loading conversations:', error);
    }
  };

  const loadMessages = async () => {
    if (!activeContact) return;
    
    try {
      const response = await fetch(`http://localhost:3001/api/messages/${activeContact.email}`, {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setMessages(data);
      }
    } catch (error) {
      console.error('Error loading messages:', error);
    }
  };

  const loadAvailableUsers = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/users', {
        credentials: 'include'
      });
      if (response.ok) {
        const users = await response.json();
        setAvailableUsers(users);
      }
    } catch (error) {
      console.error('Error loading users:', error);
    }
  };

  const sendMessage = async () => {
    if ((!messageInput.trim() && !selectedImage) || !activeContact) return;

    const payload = {
      receiverEmail: activeContact.email,
      text: messageInput.trim(),
      image: selectedImage
    };

    setMessageInput('');
    setSelectedImage(null);
    setImagePreview(null);

    try {
      const response = await fetch('http://localhost:3001/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        await loadMessages();
        await loadConversations();
      }
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert('Image size should be less than 5MB');
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target.result;
        setSelectedImage(base64);
        setImagePreview(base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const openChat = (contact) => {
    setActiveContact(contact);
    setMessages([]);
  };

  const startNewChat = (user) => {
    openChat(user);
    setShowNewChatModal(false);
    loadConversations();
  };

  const handleLogout = async () => {
    try {
      await fetch('http://localhost:3001/logout', {
        method: 'POST',
        credentials: 'include'
      });
      window.location.href = 'http://localhost:3001/login';
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const formatLastMessageTime = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 86400000) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diff < 604800000) {
      return date.toLocaleDateString([], { weekday: 'short' });
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  const getRoleIcon = (role) => {
    if (role === 'doctor') return '👨‍⚕️';
    if (role === 'patient') return '👤';
    return '👤';
  };

  const getRoleColor = (role) => {
    if (role === 'doctor') return 'bg-blue-500';
    if (role === 'patient') return 'bg-green-500';
    return 'bg-gray-500';
  };

  const filteredConversations = conversations.filter(conv =>
    conv.other_user_email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredUsers = availableUsers.filter(user =>
    user.email.toLowerCase().includes(userSearchQuery.toLowerCase())
  );

  const groupedUsers = {
    doctors: filteredUsers.filter(u => u.role === 'doctor'),
    patients: filteredUsers.filter(u => u.role === 'patient'),
    others: filteredUsers.filter(u => u.role !== 'doctor' && u.role !== 'patient')
  };

  if (!currentUser) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-gray-100">
      {/* Sidebar */}
      <div className="w-96 bg-white border-r border-gray-200 flex flex-col">
        {/* Sidebar Header */}
        <div className="p-4 bg-white border-b border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full ${getRoleColor(currentUser.role)} flex items-center justify-center text-white text-xl`}>
                {getRoleIcon(currentUser.role)}
              </div>
              <div>
                <h2 className="font-semibold text-gray-800 text-sm">{currentUser.email}</h2>
                <span className="text-xs text-green-600 flex items-center">
                  <span className="w-2 h-2 bg-green-500 rounded-full mr-1"></span>
                  Online
                </span>
              </div>
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => {
                  setShowNewChatModal(true);
                  loadAvailableUsers();
                }}
                className="p-2 rounded-full hover:bg-gray-100 transition"
                title="New Chat"
              >
                <MessageSquarePlus className="w-5 h-5 text-gray-600" />
              </button>
              <button
                onClick={handleLogout}
                className="p-2 rounded-full hover:bg-gray-100 transition"
                title="Logout"
              >
                <LogOut className="w-5 h-5 text-gray-600" />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-gray-100 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto">
          {filteredConversations.length === 0 ? (
            <div className="text-center py-12 px-4">
              <MessageSquarePlus className="w-16 h-16 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 mb-4">No conversations yet</p>
              <button
                onClick={() => {
                  setShowNewChatModal(true);
                  loadAvailableUsers();
                }}
                className="text-blue-600 hover:text-blue-700 font-medium"
              >
                Start a new chat
              </button>
            </div>
          ) : (
            filteredConversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => openChat({ email: conv.other_user_email, role: conv.other_user_role })}
                className={`p-4 cursor-pointer border-b border-gray-100 hover:bg-gray-50 transition ${
                  activeContact?.email === conv.other_user_email ? 'bg-gray-50' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-full ${getRoleColor(conv.other_user_role)} flex items-center justify-center text-white text-xl flex-shrink-0`}>
                    {getRoleIcon(conv.other_user_role)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <h4 className="font-semibold text-gray-800 truncate text-sm">
                        {conv.other_user_email}
                      </h4>
                      <span className="text-xs text-gray-500">
                        {formatLastMessageTime(conv.last_message_time)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 capitalize">
                      {conv.other_user_role || 'User'}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {!activeContact ? (
          <div className="flex-1 flex items-center justify-center bg-white">
            <div className="text-center">
              <div className="w-48 h-48 mx-auto mb-6 opacity-10">
                <MessageSquarePlus className="w-full h-full text-gray-400" />
              </div>
              <h2 className="text-3xl font-light text-gray-800 mb-3">HealthConnect Messenger</h2>
              <p className="text-gray-500 mb-6">Secure, encrypted communication between doctors and patients</p>
              <div className="flex items-center justify-center gap-2 text-sm text-gray-400">
                <Lock className="w-4 h-4" />
                <span>End-to-end encrypted</span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="bg-gray-100 p-4 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full ${getRoleColor(activeContact.role)} flex items-center justify-center text-white`}>
                    {getRoleIcon(activeContact.role)}
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-800">{activeContact.email}</h3>
                    <p className="text-xs text-gray-500 flex items-center">
                      <Lock className="w-3 h-3 text-yellow-600 mr-1" />
                      Messages are end-to-end encrypted
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="p-2 rounded-full hover:bg-white transition" title="Video Call">
                    <Video className="w-5 h-5 text-gray-600" />
                  </button>
                  <button className="p-2 rounded-full hover:bg-white transition" title="Voice Call">
                    <Phone className="w-5 h-5 text-gray-600" />
                  </button>
                  <button className="p-2 rounded-full hover:bg-white transition" title="More">
                    <MoreVertical className="w-5 h-5 text-gray-600" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-gray-50" style={{
              backgroundImage: `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect fill="%23d9d9d9" opacity="0.08" x="25" y="25" width="50" height="50"/></svg>')`
            }}>
              {messages.length === 0 ? (
                <div className="text-center py-12">
                  <div className="inline-block bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-3 text-sm">
                    <Lock className="inline-block w-4 h-4 text-yellow-600 mr-2" />
                    <span className="text-gray-700">Messages are end-to-end encrypted. No one outside this chat can read them.</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {messages.map((msg, index) => {
                    const isSent = msg.sender === currentUser.email;
                    return (
                      <div key={index} className={`flex ${isSent ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-md px-4 py-2 rounded-lg shadow-sm ${
                            isSent
                              ? 'bg-green-100 rounded-br-none'
                              : 'bg-white rounded-bl-none'
                          }`}
                        >
                          {msg.image && (
                            <img
                              src={msg.image}
                              alt="Shared"
                              className="rounded-lg mb-2 max-w-xs cursor-pointer hover:opacity-90 transition"
                              onClick={() => window.open(msg.image, '_blank')}
                            />
                          )}
                          {msg.text && (
                            <p className="text-sm text-gray-800 break-words">{msg.text}</p>
                          )}
                          <div className="flex items-center justify-end gap-1 mt-1">
                            <span className="text-xs text-gray-500">{msg.timestamp}</span>
                            {isSent && <CheckCheck className="w-3 h-3 text-blue-500" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            <div className="bg-gray-100 p-3">
              {imagePreview && (
                <div className="mb-2 bg-white rounded-lg p-2 inline-block">
                  <div className="relative">
                    <img src={imagePreview} alt="Preview" className="h-24 rounded-lg" />
                    <button
                      onClick={() => {
                        setSelectedImage(null);
                        setImagePreview(null);
                        fileInputRef.current.value = '';
                      }}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center shadow-lg hover:bg-red-600 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-full flex items-center gap-2 px-3 py-2 shadow-sm">
                <button className="p-2 rounded-full hover:bg-gray-100 transition">
                  <Smile className="w-5 h-5 text-gray-500" />
                </button>
                
                <label className="cursor-pointer p-2 rounded-full hover:bg-gray-100 transition">
                  <Paperclip className="w-5 h-5 text-gray-500" />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageSelect}
                  />
                </label>
                
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                  placeholder="Type a message"
                  className="flex-1 bg-transparent outline-none text-gray-800 placeholder-gray-400"
                />
                
                <button
                  onClick={sendMessage}
                  className="p-3 bg-green-600 text-white rounded-full hover:bg-green-700 transition disabled:opacity-50"
                  disabled={!messageInput.trim() && !selectedImage}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {showNewChatModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-96 max-h-[80vh] flex flex-col shadow-2xl">
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="text-lg font-semibold">New Chat</h3>
              <button
                onClick={() => setShowNewChatModal(false)}
                className="text-gray-500 hover:text-gray-700 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search users..."
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-gray-100 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {availableUsers.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <UserCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No other users registered yet</p>
                  <p className="text-xs mt-2">Ask others to register to start chatting</p>
                </div>
              ) : (
                <>
                  {groupedUsers.doctors.length > 0 && (
                    <>
                      <div className="px-4 py-2 bg-blue-50 border-b">
                        <h4 className="text-xs font-semibold text-blue-800 uppercase">
                          Doctors ({groupedUsers.doctors.length})
                        </h4>
                      </div>
                      {groupedUsers.doctors.map((user) => (
                        <div
                          key={user.email}
                          onClick={() => startNewChat(user)}
                          className="p-3 hover:bg-gray-50 cursor-pointer flex items-center gap-3 border-b transition"
                        >
                          <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center text-white text-xl">
                            👨‍⚕️
                          </div>
                          <div>
                            <h4 className="font-semibold text-gray-800">{user.email}</h4>
                            <p className="text-xs text-blue-600">Doctor</p>
                          </div>
                        </div>
                      ))}
                    </>
                  )}

                  {groupedUsers.patients.length > 0 && (
                    <>
                      <div className="px-4 py-2 bg-green-50 border-b">
                        <h4 className="text-xs font-semibold text-green-800 uppercase">
                          Patients ({groupedUsers.patients.length})
                        </h4>
                      </div>
                      {groupedUsers.patients.map((user) => (
                        <div
                          key={user.email}
                          onClick={() => startNewChat(user)}
                          className="p-3 hover:bg-gray-50 cursor-pointer flex items-center gap-3 border-b transition"
                        >
                          <div className="w-10 h-10 rounded-full bg-green-500 flex items-center justify-center text-white text-xl">
                            👤
                          </div>
                          <div>
                            <h4 className="font-semibold text-gray-800">{user.email}</h4>
                            <p className="text-xs text-green-600">Patient</p>
                          </div>
                        </div>
                      ))}
                    </>
                  )}

                  {groupedUsers.others.length > 0 && (
                    <>
                      <div className="px-4 py-2 bg-gray-50 border-b">
                        <h4 className="text-xs font-semibold text-gray-800 uppercase">
                          Other Users ({groupedUsers.others.length})
                        </h4>
                      </div>
                      {groupedUsers.others.map((user) => (
                        <div
                          key={user.email}
                          onClick={() => startNewChat(user)}
                          className="p-3 hover:bg-gray-50 cursor-pointer flex items-center gap-3 border-b transition"
                        >
                          <div className="w-10 h-10 rounded-full bg-gray-500 flex items-center justify-center text-white font-bold">
                            {user.email[0].toUpperCase()}
                          </div>
                          <div>
                            <h4 className="font-semibold text-gray-800">{user.email}</h4>
                            <p className="text-xs text-gray-500 capitalize">{user.role || 'User'}</p>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Conversations;