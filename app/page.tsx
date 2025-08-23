"use client"

import type React from "react"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  MessageCircle,
  Send,
  Plus,
  Users,
  Settings,
  LogOut,
  UserX,
  Sun,
  Moon,
  Menu,
  X,
  Edit3,
  Check,
  Trash2,
  Bot,
  Sparkles,
  Copy,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"

interface User {
  id: string
  username: string
  displayName: string
  password: string
  avatar?: string
  bio?: string
  blockedUsers?: string[]
  createdAt: Date
}

interface ChatGroup {
  id: string
  name: string
  description: string
  inviteCode: string
  members: string[]
  createdBy: string
  createdAt: Date
}

interface Message {
  id: string
  groupId: string
  userId: string
  content: string
  timestamp: Date
  edited?: boolean
}

interface PrivateMessage {
  id: string
  senderId: string
  receiverId: string
  content: string
  timestamp: Date
}

export default function ChatApp() {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [chatGroups, setChatGroups] = useState<ChatGroup[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [privateMessages, setPrivateMessages] = useState<PrivateMessage[]>([])
  const [activeGroup, setActiveGroup] = useState<string | null>(null)
  const [activePrivateChat, setActivePrivateChat] = useState<string | null>(null)
  const [newMessage, setNewMessage] = useState("")
  const [showProfile, setShowProfile] = useState(false)
  const [allUsers, setAllUsers] = useState<User[]>([])
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const { toast } = useToast()

  const [authMode, setAuthMode] = useState<"login" | "register">("login")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [joinCode, setJoinCode] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [theme, setTheme] = useState<"light" | "dark" | "blue" | "green">("light")
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>("default")

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editingContent, setEditingContent] = useState("")
  const [isAIChatActive, setIsAIChatActive] = useState(false)
  const [aiMessages, setAiMessages] = useState<Message[]>([])

  // Load data from localStorage on mount
  useEffect(() => {
    const savedSession = localStorage.getItem("realtime_chat_db_session")
    const savedGroups = localStorage.getItem("realtime_chat_db_groups")
    const savedMessages = localStorage.getItem("realtime_chat_db_messages")
    const savedPrivateMessages = localStorage.getItem("realtime_chat_db_private_messages")
    const savedUsers = localStorage.getItem("realtime_chat_db_users")
    const savedTheme = localStorage.getItem("realtime_chat_db_theme") as "light" | "dark" | "blue" | "green"

    if (savedSession) {
      const session = JSON.parse(savedSession)
      const users = JSON.parse(savedUsers || "[]")
      const user = users.find((u: User) => u.id === session.userId)
      if (user) {
        setCurrentUser(user)
        setIsLoggedIn(true)
      } else {
        localStorage.removeItem("realtime_chat_db_session")
      }
    }

    if (savedGroups) setChatGroups(JSON.parse(savedGroups))
    if (savedMessages) setMessages(JSON.parse(savedMessages))
    if (savedPrivateMessages) setPrivateMessages(JSON.parse(savedPrivateMessages))
    if (savedUsers) setAllUsers(JSON.parse(savedUsers))
    if (savedTheme) {
      setTheme(savedTheme)
      applyTheme(savedTheme)
    }
  }, [])

  // Save data to localStorage
  const saveToStorage = (key: string, data: any) => {
    localStorage.setItem(`realtime_chat_db_${key}`, JSON.stringify(data))
  }

  const toggleBlockUser = (userId: string) => {
    if (!currentUser) return

    const isBlocked = currentUser.blockedUsers?.includes(userId) || false
    const updatedBlockedUsers = isBlocked
      ? (currentUser.blockedUsers || []).filter((id) => id !== userId)
      : [...(currentUser.blockedUsers || []), userId]

    const updatedUser = {
      ...currentUser,
      blockedUsers: updatedBlockedUsers,
    }

    setCurrentUser(updatedUser)

    // Update user in allUsers array
    const updatedAllUsers = allUsers.map((user) => (user.id === currentUser.id ? updatedUser : user))
    setAllUsers(updatedAllUsers)
    saveToStorage("users", updatedAllUsers)

    const blockedUser = allUsers.find((u) => u.id === userId)
    toast({
      title: isBlocked ? "User Unblocked" : "User Blocked",
      description: `${blockedUser?.displayName || "User"} has been ${isBlocked ? "unblocked" : "blocked"}`,
    })

    // If we're in a private chat with this user and just blocked them, close the chat
    if (!isBlocked && activePrivateChat === userId) {
      setActivePrivateChat(null)
      setActiveGroup(null)
    }
  }

  useEffect(() => {
    // Request notification permission on app load
    if ("Notification" in window) {
      setNotificationPermission(Notification.permission)
      if (Notification.permission === "default") {
        Notification.requestPermission().then((permission) => {
          setNotificationPermission(permission)
        })
      }
    }
  }, [])

  const showNotification = (title: string, body: string, icon?: string) => {
    // Show browser notification if permission granted
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, {
        body,
        icon: icon || "/chat-notification-icon.png",
        tag: "chat-message", // Prevents duplicate notifications
      })
    }

    // Show toast notification as fallback
    toast({
      title,
      description: body,
      duration: 3000,
    })
  }

  const sendPrivateMessage = () => {
    if (!currentUser || !activePrivateChat || !newMessage.trim()) return

    // Check if the receiver has blocked the sender
    const receiver = allUsers.find((u) => u.id === activePrivateChat)
    if (receiver?.blockedUsers?.includes(currentUser.id)) {
      toast({
        title: "Message Not Sent",
        description: "This user has blocked you",
        variant: "destructive",
      })
      return
    }

    const message: PrivateMessage = {
      id: Date.now().toString(),
      senderId: currentUser.id,
      receiverId: activePrivateChat,
      content: newMessage.trim(),
      timestamp: new Date(),
    }

    const updatedMessages = [...privateMessages, message]
    setPrivateMessages(updatedMessages)
    saveToStorage("private_messages", updatedMessages)
    setNewMessage("")

    setTimeout(() => {
      if (receiver && !receiver.blockedUsers?.includes(currentUser.id)) {
        showNotification(
          `New private message from ${currentUser.displayName}`,
          message.content.length > 50 ? message.content.substring(0, 50) + "..." : message.content,
          currentUser.avatar,
        )
      }
    }, 100)
  }

  const sendMessage = () => {
    if (activePrivateChat) {
      sendPrivateMessage()
    } else if (currentUser && activeGroup && newMessage.trim()) {
      const message: Message = {
        id: Date.now().toString(),
        groupId: activeGroup,
        userId: currentUser.id,
        content: newMessage.trim(),
        timestamp: new Date(),
      }

      const updatedMessages = [...messages, message]
      setMessages(updatedMessages)
      saveToStorage("messages", updatedMessages)
      setNewMessage("")

      const group = chatGroups.find((g) => g.id === activeGroup)
      if (group) {
        setTimeout(() => {
          showNotification(
            `New message in ${group.name}`,
            `${currentUser.displayName}: ${message.content.length > 50 ? message.content.substring(0, 50) + "..." : message.content}`,
            currentUser.avatar,
          )
        }, 100)
      }
    }
  }

  const startPrivateChat = (userId: string) => {
    setActivePrivateChat(userId)
    setActiveGroup(null)
  }

  const handleAuth = () => {
    if (!username.trim() || !password.trim()) {
      toast({
        title: "Missing Information",
        description: "Please enter both username and password",
        variant: "destructive",
      })
      return
    }

    const users = JSON.parse(localStorage.getItem("realtime_chat_db_users") || "[]")

    if (authMode === "login") {
      const user = users.find((u: User) => u.username === username.trim() && u.password === password)
      if (user) {
        setCurrentUser(user)
        setIsLoggedIn(true)
        setAllUsers(users)
        saveToStorage("session", { userId: user.id, loginTime: new Date() })
        toast({
          title: "Welcome back!",
          description: `Successfully logged in as ${user.displayName}`,
        })
      } else {
        toast({
          title: "Login Failed",
          description: "Invalid username or password",
          variant: "destructive",
        })
      }
    } else {
      const existingUser = users.find((u: User) => u.username === username.trim())
      if (existingUser) {
        toast({
          title: "Username Taken",
          description: "This username is already registered. Please choose another.",
          variant: "destructive",
        })
        return
      }

      const newUser: User = {
        id: Date.now().toString(),
        username: username.trim(),
        displayName: displayName.trim() || username.trim(),
        password: password,
        bio: "",
        blockedUsers: [],
        createdAt: new Date(),
      }

      const updatedUsers = [...users, newUser]
      saveToStorage("users", updatedUsers)
      setCurrentUser(newUser)
      setAllUsers(updatedUsers)
      setIsLoggedIn(true)
      saveToStorage("session", { userId: newUser.id, loginTime: new Date() })

      toast({
        title: "Registration Successful!",
        description: `Welcome to ChatGroups, ${newUser.displayName}!`,
      })
    }

    setUsername("")
    setPassword("")
    setDisplayName("")
  }

  const createGroup = () => {
    if (!currentUser) return

    const groupName = prompt("Enter group name:")
    if (!groupName?.trim()) return

    const newGroup: ChatGroup = {
      id: Date.now().toString(),
      name: groupName.trim(),
      description: "A new chat group",
      inviteCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
      members: [currentUser.id],
      createdBy: currentUser.id,
      createdAt: new Date(),
    }

    const updatedGroups = [...chatGroups, newGroup]
    setChatGroups(updatedGroups)
    saveToStorage("groups", updatedGroups)
    setActiveGroup(newGroup.id)
    setActivePrivateChat(null)

    toast({
      title: "Group Created!",
      description: `${groupName} has been created. Share the invite code: ${newGroup.inviteCode}`,
    })
  }

  const joinGroup = () => {
    if (!currentUser || !joinCode.trim()) return

    const group = chatGroups.find((g) => g.inviteCode === joinCode.trim().toUpperCase())
    if (!group) {
      toast({
        title: "Invalid Code",
        description: "The invite code you entered is not valid.",
        variant: "destructive",
      })
      return
    }

    if (group.members.includes(currentUser.id)) {
      toast({
        title: "Already a Member",
        description: "You're already a member of this group.",
      })
      setActiveGroup(group.id)
      setActivePrivateChat(null)
      return
    }

    const updatedGroup = { ...group, members: [...group.members, currentUser.id] }
    const updatedGroups = chatGroups.map((g) => (g.id === group.id ? updatedGroup : g))
    setChatGroups(updatedGroups)
    saveToStorage("groups", updatedGroups)
    setActiveGroup(group.id)
    setActivePrivateChat(null)
    setJoinCode("")

    toast({
      title: "Joined Group!",
      description: `You've successfully joined ${group.name}`,
    })
  }

  const copyInviteCode = (code: string) => {
    navigator.clipboard.writeText(code)
    setCopiedCode(code)
    setTimeout(() => setCopiedCode(null), 2000)
    toast({
      title: "Copied!",
      description: "Invite code copied to clipboard",
    })
  }

  const updateProfile = () => {
    if (!currentUser) return

    const newDisplayName = prompt("Enter new display name:", currentUser.displayName)
    const newBio = prompt("Enter bio:", currentUser.bio || "")

    if (newDisplayName !== null) {
      const updatedUser = {
        ...currentUser,
        displayName: newDisplayName.trim() || currentUser.displayName,
        bio: newBio?.trim() || "",
      }
      setCurrentUser(updatedUser)

      const updatedAllUsers = allUsers.map((user) => (user.id === currentUser.id ? updatedUser : user))
      setAllUsers(updatedAllUsers)
      saveToStorage("users", updatedAllUsers)

      toast({
        title: "Profile Updated",
        description: "Your profile has been updated successfully",
      })
    }
  }

  const logout = () => {
    setCurrentUser(null)
    setIsLoggedIn(false)
    setActiveGroup(null)
    setActivePrivateChat(null)
    setShowProfile(false)
    localStorage.removeItem("realtime_chat_db_session")

    toast({
      title: "Logged Out",
      description: "You have been successfully logged out",
    })
  }

  const handleAvatarUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !currentUser) return

    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid File",
        description: "Please select an image file (PNG, JPG, GIF, etc.)",
        variant: "destructive",
      })
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "File Too Large",
        description: "Please select an image smaller than 5MB",
        variant: "destructive",
      })
      return
    }

    setIsUploadingAvatar(true)

    const reader = new FileReader()
    reader.onload = (e) => {
      const base64String = e.target?.result as string
      const updatedUser = {
        ...currentUser,
        avatar: base64String,
      }
      setCurrentUser(updatedUser)

      const updatedAllUsers = allUsers.map((user) => (user.id === currentUser.id ? updatedUser : user))
      setAllUsers(updatedAllUsers)
      saveToStorage("users", updatedAllUsers)
      setIsUploadingAvatar(false)

      toast({
        title: "Profile Picture Updated",
        description: "Your profile picture has been updated successfully",
      })
    }

    reader.onerror = () => {
      setIsUploadingAvatar(false)
      toast({
        title: "Upload Failed",
        description: "Failed to upload the image. Please try again.",
        variant: "destructive",
      })
    }

    reader.readAsDataURL(file)
  }

  const removeAvatar = () => {
    if (!currentUser) return

    const updatedUser = {
      ...currentUser,
      avatar: undefined,
    }
    setCurrentUser(updatedUser)

    const updatedAllUsers = allUsers.map((user) => (user.id === currentUser.id ? updatedUser : user))
    setAllUsers(updatedAllUsers)
    saveToStorage("users", updatedAllUsers)

    toast({
      title: "Profile Picture Removed",
      description: "Your profile picture has been removed",
    })
  }

  const applyTheme = (newTheme: "light" | "dark" | "blue" | "green") => {
    const root = document.documentElement
    root.classList.remove("light", "dark", "theme-blue", "theme-green")

    if (newTheme === "dark") {
      root.classList.add("dark")
    } else if (newTheme === "blue") {
      root.classList.add("theme-blue")
    } else if (newTheme === "green") {
      root.classList.add("theme-green")
    }
  }

  const changeTheme = (newTheme: "light" | "dark" | "blue" | "green") => {
    setTheme(newTheme)
    applyTheme(newTheme)
    localStorage.setItem("realtime_chat_db_theme", newTheme)
  }

  const activeGroupData = chatGroups.find((g) => g.id === activeGroup)
  const groupMessages = messages.filter((m) => m.groupId === activeGroup)
  const userGroups = chatGroups.filter((g) => currentUser && g.members.includes(currentUser.id))

  const privateChatMessages = activePrivateChat
    ? privateMessages
        .filter(
          (m) =>
            (m.senderId === currentUser?.id && m.receiverId === activePrivateChat) ||
            (m.senderId === activePrivateChat && m.receiverId === currentUser?.id),
        )
        .filter((m) => {
          // Don't show messages from blocked users
          const isFromBlockedUser = currentUser?.blockedUsers?.includes(m.senderId)
          return !isFromBlockedUser
        })
    : []

  const availableUsers = allUsers.filter(
    (user) => user.id !== currentUser?.id && !currentUser?.blockedUsers?.includes(user.id),
  )

  const activePrivateChatUser = allUsers.find((u) => u.id === activePrivateChat)

  useEffect(() => {
    const checkForNewMessages = () => {
      if (!currentUser) return

      // Check for new group messages
      const storedMessages = JSON.parse(localStorage.getItem("realtime_chat_db_messages") || "[]")
      const newGroupMessages = storedMessages.filter(
        (msg: Message) =>
          msg.userId !== currentUser.id &&
          !messages.find((m) => m.id === msg.id) &&
          chatGroups.some((g) => g.id === msg.groupId && g.members.includes(currentUser.id)),
      )

      // Check for new private messages
      const storedPrivateMessages = JSON.parse(localStorage.getItem("realtime_chat_db_private_messages") || "[]")
      const newPrivateMessages = storedPrivateMessages.filter(
        (msg: PrivateMessage) =>
          msg.senderId !== currentUser.id &&
          msg.receiverId === currentUser.id &&
          !privateMessages.find((m) => m.id === msg.id) &&
          !currentUser.blockedUsers?.includes(msg.senderId),
      )

      // Show notifications for new messages
      newGroupMessages.forEach((msg: Message) => {
        const sender = allUsers.find((u) => u.id === msg.userId)
        const group = chatGroups.find((g) => g.id === msg.groupId)
        if (sender && group) {
          showNotification(
            `New message in ${group.name}`,
            `${sender.displayName}: ${msg.content.length > 50 ? msg.content.substring(0, 50) + "..." : msg.content}`,
            sender.avatar,
          )
        }
      })

      newPrivateMessages.forEach((msg: PrivateMessage) => {
        const sender = allUsers.find((u) => u.id === msg.senderId)
        if (sender) {
          showNotification(
            `New private message from ${sender.displayName}`,
            msg.content.length > 50 ? msg.content.substring(0, 50) + "..." : msg.content,
            sender.avatar,
          )
        }
      })

      // Update state with new messages
      if (newGroupMessages.length > 0) {
        setMessages(storedMessages)
      }
      if (newPrivateMessages.length > 0) {
        setPrivateMessages(storedPrivateMessages)
      }
    }

    // Check for new messages every 2 seconds (simulating real-time)
    const interval = setInterval(checkForNewMessages, 2000)
    return () => clearInterval(interval)
  }, [currentUser, messages, privateMessages, chatGroups, allUsers])

  const startEditingMessage = (message: Message) => {
    setEditingMessageId(message.id)
    setEditingContent(message.content)
  }

  const saveEditedMessage = () => {
    if (!editingMessageId || !editingContent.trim()) return

    const messages = JSON.parse(localStorage.getItem("realtime_chat_db_messages") || "[]")
    const updatedMessages = messages.map((msg: Message) =>
      msg.id === editingMessageId ? { ...msg, content: editingContent.trim(), edited: true } : msg,
    )
    localStorage.setItem("realtime_chat_db_messages", JSON.stringify(updatedMessages))
    setMessages(updatedMessages)
    setEditingMessageId(null)
    setEditingContent("")
  }

  const deleteMessage = (messageId: string) => {
    const messages = JSON.parse(localStorage.getItem("realtime_chat_db_messages") || "[]")
    const updatedMessages = messages.filter((msg: Message) => msg.id !== messageId)
    localStorage.setItem("realtime_chat_db_messages", JSON.stringify(updatedMessages))
    setMessages(updatedMessages)
  }

  const sendAIMessage = async () => {
    if (!newMessage.trim()) return

    const userMessage: Message = {
      id: Date.now().toString(),
      groupId: "ai-chat",
      userId: currentUser!.id,
      content: newMessage.trim(),
      timestamp: new Date(),
    }

    const updatedAiMessages = [...aiMessages, userMessage]
    setAiMessages(updatedAiMessages)
    setNewMessage("")

    // Simulate AI response
    setTimeout(() => {
      const aiResponse: Message = {
        id: (Date.now() + 1).toString(),
        groupId: "ai-chat",
        userId: "ai-assistant",
        content: generateAIResponse(userMessage.content),
        timestamp: new Date(),
      }
      setAiMessages((prev) => [...prev, aiResponse])
    }, 1000)
  }

  const generateAIResponse = (userInput: string): string => {
    const responses = [
      "That's an interesting point! Let me help you with that.",
      "I understand what you're asking. Here's my perspective...",
      "Great question! Based on what you've shared, I'd suggest...",
      "I'm here to help! Let me break this down for you.",
      "That's a thoughtful message. Here's what I think...",
      "Thanks for sharing that with me. My response would be...",
    ]
    return responses[Math.floor(Math.random() * responses.length)]
  }

  const login = () => {
    if (!username.trim() || !password.trim()) {
      toast({
        title: "Missing Information",
        description: "Please enter both username and password",
        variant: "destructive",
      })
      return
    }

    const users = JSON.parse(localStorage.getItem("realtime_chat_db_users") || "[]")

    const user = users.find((u: User) => u.username === username.trim() && u.password === password)
    if (user) {
      setCurrentUser(user)
      setIsLoggedIn(true)
      setAllUsers(users)
      saveToStorage("session", { userId: user.id, loginTime: new Date() })
      toast({
        title: "Welcome back!",
        description: `Successfully logged in as ${user.displayName}`,
      })
    } else {
      toast({
        title: "Login Failed",
        description: "Invalid username or password",
        variant: "destructive",
      })
    }

    setUsername("")
    setPassword("")
    setDisplayName("")
  }

  const register = () => {
    if (!username.trim() || !password.trim()) {
      toast({
        title: "Missing Information",
        description: "Please enter both username and password",
        variant: "destructive",
      })
      return
    }

    const users = JSON.parse(localStorage.getItem("realtime_chat_db_users") || "[]")

    const existingUser = users.find((u: User) => u.username === username.trim())
    if (existingUser) {
      toast({
        title: "Username Taken",
        description: "This username is already registered. Please choose another.",
        variant: "destructive",
      })
      return
    }

    const newUser: User = {
      id: Date.now().toString(),
      username: username.trim(),
      displayName: displayName.trim() || username.trim(),
      password: password,
      bio: "",
      blockedUsers: [],
      createdAt: new Date(),
    }

    const updatedUsers = [...users, newUser]
    saveToStorage("users", updatedUsers)
    setCurrentUser(newUser)
    setAllUsers(updatedUsers)
    setIsLoggedIn(true)
    saveToStorage("session", { userId: newUser.id, loginTime: new Date() })

    toast({
      title: "Registration Successful!",
      description: `Welcome to ChatGroups, ${newUser.displayName}!`,
    })

    setUsername("")
    setPassword("")
    setDisplayName("")
  }

  const users = JSON.parse(localStorage.getItem("realtime_chat_db_users") || "[]")
  const otherUsers = users.filter(
    (user: User) => user.id !== currentUser?.id && !currentUser?.blockedUsers?.includes(user.id),
  )
  const blockedUsers = currentUser?.blockedUsers || []
  const filteredMessages = activeGroup ? messages.filter((m) => m.groupId === activeGroup) : []

  // Authentication screen
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-muted to-card flex items-center justify-center p-3 sm:p-4 md:p-6">
        <Card className="w-full max-w-sm sm:max-w-md mx-auto shadow-xl border-0 bg-card/80 backdrop-blur-sm animate-fade-in">
          <CardHeader className="text-center space-y-3 sm:space-y-4 p-4 sm:p-6">
            <div className="mx-auto w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-primary to-secondary rounded-2xl flex items-center justify-center shadow-lg">
              <div className="relative">
                <MessageCircle className="w-6 h-6 sm:w-8 sm:h-8 text-primary-foreground" />
                <div className="absolute -top-1 -right-1 w-2 h-2 sm:w-3 sm:h-3 bg-accent rounded-full animate-pulse"></div>
              </div>
            </div>
            <div>
              <CardTitle className="text-xl sm:text-2xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                ChatConnect
              </CardTitle>
              <CardDescription className="text-muted-foreground mt-2 text-sm sm:text-base">
                Professional secure messaging platform
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 sm:space-y-6 p-4 sm:p-6 pt-0">
            <Tabs value={authMode} onValueChange={(v) => setAuthMode(v as "login" | "register")}>
              <TabsList className="grid w-full grid-cols-2 bg-muted/50 h-9 sm:h-10">
                <TabsTrigger value="login" className="font-medium text-xs sm:text-sm">
                  Sign In
                </TabsTrigger>
                <TabsTrigger value="register" className="font-medium text-xs sm:text-sm">
                  Create Account
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="space-y-3 sm:space-y-4 animate-slide-up">
                <div className="space-y-2">
                  <Label htmlFor="username" className="text-sm">
                    Username
                  </Label>
                  <Input
                    id="username"
                    placeholder="Enter your username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-10 sm:h-11"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm">
                    Password
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 sm:h-11"
                  />
                </div>
                <Button onClick={login} className="w-full font-medium h-10 sm:h-11">
                  Sign In
                </Button>
              </TabsContent>

              <TabsContent value="register" className="space-y-3 sm:space-y-4 animate-slide-up">
                <div className="space-y-2">
                  <Label htmlFor="reg-username" className="text-sm">
                    Username
                  </Label>
                  <Input
                    id="reg-username"
                    placeholder="Choose a username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-10 sm:h-11"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-password" className="text-sm">
                    Password
                  </Label>
                  <Input
                    id="reg-password"
                    type="password"
                    placeholder="Create a password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 sm:h-11"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="display-name" className="text-sm">
                    Display Name
                  </Label>
                  <Input
                    id="display-name"
                    placeholder="Your display name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-10 sm:h-11"
                  />
                </div>
                <Button onClick={register} className="w-full font-medium h-10 sm:h-11">
                  Create Account
                </Button>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (showProfile) {
    return (
      <div className="min-h-screen bg-background p-4 sm:p-6">
        <div className="max-w-2xl mx-auto">
          <Card className="shadow-lg border-0 bg-card animate-fade-in">
            <CardHeader className="border-b border-border/50">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xl font-bold text-card-foreground">Profile Settings</CardTitle>
                <div className="flex items-center gap-3">
                  <select
                    value={theme}
                    onChange={(e) => changeTheme(e.target.value as "light" | "dark")}
                    className="px-3 py-2 text-sm border border-border rounded-lg bg-background text-foreground font-medium focus:ring-2 focus:ring-ring focus:border-transparent"
                  >
                    <option value="light">Light Theme</option>
                    <option value="dark">Dark Theme</option>
                  </select>
                  <Button variant="outline" onClick={() => setShowProfile(false)} size="sm" className="font-medium">
                    <span className="hidden sm:inline">Back to Chat</span>
                    <span className="sm:hidden">Back</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-8 pt-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
                <div className="relative mx-auto sm:mx-0">
                  <Avatar className="w-20 h-20">
                    <AvatarImage src={currentUser.avatar || "/placeholder.svg"} />
                    <AvatarFallback className="text-lg">
                      {currentUser.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {isUploadingAvatar && (
                    <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center">
                      <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                </div>
                <div className="space-y-1 flex-1 text-center sm:text-left">
                  <h3 className="text-xl font-semibold">{currentUser.displayName}</h3>
                  <p className="text-muted-foreground">@{currentUser.username}</p>
                  <p className="text-sm">{currentUser.bio || "No bio set"}</p>
                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingAvatar}
                      className="w-full sm:w-auto"
                    >
                      {currentUser.avatar ? "Change Picture" : "Upload Picture"}
                    </Button>
                    {currentUser.avatar && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={removeAvatar}
                        disabled={isUploadingAvatar}
                        className="w-full sm:w-auto bg-transparent"
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button onClick={updateProfile} className="w-full sm:w-auto">
                  Edit Profile
                </Button>
                <Button variant="destructive" onClick={logout} className="w-full sm:w-auto">
                  Logout
                </Button>
              </div>
              <Separator />
              <div>
                <h4 className="font-semibold mb-3">Your Groupschats ({userGroups.length})</h4>
                <div className="space-y-2">
                  {userGroups.map((group) => (
                    <div key={group.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <p className="font-medium">{group.name}</p>
                        <p className="text-sm text-muted-foreground">{group.members.length} members</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">{group.inviteCode}</Badge>
                        <Button size="sm" variant="outline" onClick={() => copyInviteCode(group.inviteCode)}>
                          {copiedCode === group.inviteCode ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <Separator />
              <div>
                <h4 className="font-semibold mb-3">Blocked Users ({currentUser.blockedUsers?.length || 0})</h4>
                <div className="space-y-2">
                  {currentUser.blockedUsers?.length ? (
                    currentUser.blockedUsers.map((blockedUserId) => {
                      const blockedUser = allUsers.find((u) => u.id === blockedUserId)
                      if (!blockedUser) return null
                      return (
                        <div key={blockedUserId} className="flex items-center justify-between p-3 border rounded-lg">
                          <div className="flex items-center gap-3">
                            <Avatar className="w-8 h-8">
                              <AvatarImage src={blockedUser.avatar || "/placeholder.svg"} />
                              <AvatarFallback>{blockedUser.displayName.charAt(0).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium">{blockedUser.displayName}</p>
                              <p className="text-sm text-muted-foreground">@{blockedUser.username}</p>
                            </div>
                          </div>
                          <Button size="sm" variant="outline" onClick={() => toggleBlockUser(blockedUserId)}>
                            Unblock
                          </Button>
                        </div>
                      )
                    })
                  ) : (
                    <p className="text-sm text-muted-foreground">No blocked users</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex relative overflow-hidden">
      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden animate-fade-in"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`
        fixed lg:relative inset-y-0 left-0 z-50 lg:z-auto
        w-72 sm:w-80 max-w-[85vw] sm:max-w-80 
        border-r border-sidebar-border bg-sidebar flex flex-col
        transform transition-transform duration-300 ease-in-out lg:transform-none
        ${isMobileSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        shadow-xl lg:shadow-none
      `}
      >
        <div className="p-4 sm:p-6 border-b border-sidebar-border bg-gradient-to-r from-sidebar to-sidebar/80">
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-sidebar-primary to-sidebar-accent rounded-xl flex items-center justify-center shadow-md shrink-0">
                <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 text-sidebar-primary-foreground" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold bg-gradient-to-r from-sidebar-primary to-sidebar-accent bg-clip-text text-transparent truncate">
                  ChatConnect
                </h1>
                <p className="text-xs text-sidebar-foreground/70 font-medium">Professional Chat</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => changeTheme(theme === "light" ? "dark" : "light")}
                className="w-8 h-8 sm:w-9 sm:h-9 p-0 hover:bg-sidebar-accent/20"
                title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              >
                {theme === "dark" ? (
                  <Sun className="w-3 h-3 sm:w-4 sm:h-4 text-sidebar-foreground" />
                ) : (
                  <Moon className="w-3 h-3 sm:w-4 sm:h-4 text-sidebar-foreground" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowProfile(true)}
                className="w-8 h-8 sm:w-9 sm:h-9 p-0 hover:bg-sidebar-accent/20"
                title="Profile Settings"
              >
                <Settings className="w-3 h-3 sm:w-4 sm:h-4 text-sidebar-foreground" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={logout}
                className="w-8 h-8 sm:w-9 sm:h-9 p-0 hover:bg-destructive/20 hover:text-destructive"
                title="Sign Out"
              >
                <LogOut className="w-3 h-3 sm:w-4 sm:h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 p-0 hover:bg-sidebar-accent/20"
                onClick={() => setIsMobileSidebarOpen(false)}
              >
                <X className="w-3 h-3 sm:w-4 sm:h-4 text-sidebar-foreground" />
              </Button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="Enter invite code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              className="flex-1 h-9 sm:h-10 text-sm"
              maxLength={6}
            />
            <Button onClick={joinGroup} size="sm" className="font-medium h-9 sm:h-10 px-3 sm:px-4 whitespace-nowrap">
              <Plus className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-2" />
              <span className="hidden sm:inline">Join</span>
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-3 sm:p-4">
            <div className="mb-4 sm:mb-6">
              <div className="flex items-center justify-between mb-2 sm:mb-3">
                <h3 className="text-xs sm:text-sm font-semibold text-sidebar-foreground/80 uppercase tracking-wider">
                  AI Assistant
                </h3>
              </div>
              <Button
                variant={isAIChatActive ? "default" : "ghost"}
                onClick={() => {
                  setIsAIChatActive(true)
                  setActiveGroup(null)
                  setActivePrivateChat(null)
                  setIsMobileSidebarOpen(false)
                }}
                className="w-full justify-start p-2 sm:p-3 h-auto font-medium group"
              >
                <div className="flex items-center gap-2 sm:gap-3 w-full min-w-0">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="font-semibold text-sm sm:text-base truncate flex items-center gap-2">
                      AI Assistant
                      <Sparkles className="w-3 h-3 text-purple-400" />
                    </div>
                    <div className="text-xs text-muted-foreground truncate">Chat with AI</div>
                  </div>
                </div>
              </Button>
            </div>

            <div className="mb-4 sm:mb-6">
              <div className="flex items-center justify-between mb-2 sm:mb-3">
                <h3 className="text-xs sm:text-sm font-semibold text-sidebar-foreground/80 uppercase tracking-wider">
                  Groups ({userGroups.length})
                </h3>
                <Button onClick={createGroup} size="sm" variant="ghost" className="h-6 w-6 p-0">
                  <Plus className="w-3 h-3" />
                </Button>
              </div>
              <div className="space-y-1 sm:space-y-2">
                {userGroups.map((group) => (
                  <Button
                    key={group.id}
                    variant={activeGroup === group.id ? "default" : "ghost"}
                    onClick={() => {
                      setActiveGroup(group.id)
                      setActivePrivateChat(null)
                      setIsAIChatActive(false)
                      setIsMobileSidebarOpen(false)
                    }}
                    className="w-full justify-start p-2 sm:p-3 h-auto font-medium group"
                  >
                    <div className="flex items-center gap-2 sm:gap-3 w-full min-w-0">
                      <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-sidebar-primary to-sidebar-accent rounded-full flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4 sm:w-5 sm:h-5 text-sidebar-primary-foreground" />
                      </div>
                      <div className="min-w-0 text-left">
                        <div className="font-semibold text-sm sm:text-base truncate">{group.name}</div>
                        <div className="text-xs text-muted-foreground truncate">{group.members.length} members</div>
                      </div>
                    </div>
                  </Button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2 sm:mb-3">
                <h3 className="text-xs sm:text-sm font-semibold text-sidebar-foreground/80 uppercase tracking-wider">
                  Users ({otherUsers.length})
                </h3>
              </div>
              <div className="space-y-1 sm:space-y-2">
                {otherUsers.map((user) => (
                  <Button
                    key={user.id}
                    variant={activePrivateChat === user.id ? "default" : "ghost"}
                    onClick={() => {
                      setActivePrivateChat(user.id)
                      setActiveGroup(null)
                      setIsAIChatActive(false)
                      setIsMobileSidebarOpen(false)
                    }}
                    className="w-full justify-start p-2 sm:p-3 h-auto font-medium group"
                  >
                    <div className="flex items-center gap-2 sm:gap-3 w-full min-w-0">
                      <Avatar className="w-8 h-8 sm:w-10 sm:h-10 shrink-0">
                        <AvatarImage src={user.avatar || "/placeholder.svg"} />
                        <AvatarFallback className="text-xs sm:text-sm font-semibold">
                          {user.displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 text-left">
                        <div className="font-semibold text-sm sm:text-base truncate">{user.displayName}</div>
                        <div className="text-xs text-muted-foreground truncate">@{user.username}</div>
                      </div>
                    </div>
                    {blockedUsers.includes(user.id) && (
                      <Badge variant="secondary" className="ml-auto shrink-0 text-xs">
                        Blocked
                      </Badge>
                    )}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-background">
        {activeGroupData || activePrivateChatUser || isAIChatActive ? (
          <>
            <div className="p-3 sm:p-4 border-b border-border bg-card/50 backdrop-blur-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="lg:hidden shrink-0 w-8 h-8 p-0"
                    onClick={() => setIsMobileSidebarOpen(true)}
                  >
                    <Menu className="w-4 h-4" />
                  </Button>

                  {isAIChatActive ? (
                    <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                      <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shrink-0">
                        <Bot className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-bold truncate text-card-foreground flex items-center gap-2">
                          AI Assistant
                          <Sparkles className="w-4 h-4 text-purple-400" />
                        </h2>
                        <p className="text-xs sm:text-sm text-muted-foreground truncate">
                          Your personal AI chat companion
                        </p>
                      </div>
                    </div>
                  ) : activePrivateChatUser ? (
                    <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                      <Avatar className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 ring-2 ring-border">
                        <AvatarImage src={activePrivateChatUser.avatar || "/placeholder.svg"} />
                        <AvatarFallback className="font-semibold bg-primary text-primary-foreground text-xs sm:text-sm">
                          {activePrivateChatUser.displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-bold truncate text-card-foreground">
                          {activePrivateChatUser.displayName}
                        </h2>
                        <p className="text-xs sm:text-sm text-muted-foreground truncate">
                          @{activePrivateChatUser.username}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-bold truncate text-card-foreground">
                        {activeGroupData?.name}
                      </h2>
                      <p className="text-xs sm:text-sm text-muted-foreground truncate">
                        {activeGroupData?.members.length} members • Invite: {activeGroupData?.inviteCode}
                      </p>
                    </div>
                  )}
                </div>
                <div className="flex gap-1 sm:gap-2 shrink-0">
                  {activePrivateChatUser && !isAIChatActive && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleBlockUser(activePrivateChatUser.id)}
                      className="font-medium h-8 sm:h-9 px-2 sm:px-3"
                    >
                      <UserX className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-2" />
                      <span className="hidden sm:inline">
                        {blockedUsers.includes(activePrivateChatUser.id) ? "Unblock" : "Block"}
                      </span>
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 sm:space-y-4">
              {(isAIChatActive ? aiMessages : filteredMessages).map((message) => {
                const sender =
                  message.userId === "ai-assistant"
                    ? { displayName: "AI Assistant", avatar: null, id: "ai-assistant" }
                    : users.find((u) => u.id === message.userId)
                const isOwn = message.userId === currentUser?.id
                const isEditing = editingMessageId === message.id

                return (
                  <div key={message.id} className={`flex gap-2 sm:gap-3 group ${isOwn ? "flex-row-reverse" : ""}`}>
                    <Avatar className="w-8 h-8 sm:w-10 sm:h-10 shrink-0">
                      {message.userId === "ai-assistant" ? (
                        <div className="w-full h-full bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
                          <Bot className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                        </div>
                      ) : (
                        <>
                          <AvatarImage src={sender?.avatar || "/placeholder.svg"} />
                          <AvatarFallback className="text-xs sm:text-sm font-semibold">
                            {sender?.displayName?.charAt(0).toUpperCase() || "?"}
                          </AvatarFallback>
                        </>
                      )}
                    </Avatar>
                    <div className={`flex-1 min-w-0 ${isOwn ? "text-right" : ""}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs sm:text-sm font-semibold text-card-foreground">
                          {sender?.displayName || "Unknown User"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(message.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {message.edited && <span className="text-xs text-muted-foreground italic">(edited)</span>}
                      </div>

                      {isEditing ? (
                        <div className="space-y-2">
                          <Textarea
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                            className="min-h-[60px] text-sm resize-none"
                            autoFocus
                          />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={saveEditedMessage} className="h-7 px-2 text-xs">
                              <Check className="w-3 h-3 mr-1" />
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingMessageId(null)
                                setEditingContent("")
                              }}
                              className="h-7 px-2 text-xs"
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`
                          inline-block max-w-full sm:max-w-md lg:max-w-lg xl:max-w-xl 
                          p-2 sm:p-3 rounded-2xl text-sm sm:text-base leading-relaxed
                          ${
                            isOwn
                              ? "bg-primary text-primary-foreground ml-auto"
                              : message.userId === "ai-assistant"
                                ? "bg-gradient-to-br from-purple-100 to-pink-100 dark:from-purple-900/30 dark:to-pink-900/30 text-foreground border border-purple-200 dark:border-purple-700"
                                : "bg-muted text-muted-foreground"
                          }
                          break-words
                        `}
                        >
                          {message.content}

                          {isOwn && !isAIChatActive && (
                            <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 mt-2 flex gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditingMessage(message)}
                                className="h-6 w-6 p-0 hover:bg-primary-foreground/20"
                              >
                                <Edit3 className="w-3 h-3" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => deleteMessage(message.id)}
                                className="h-6 w-6 p-0 hover:bg-destructive/20 hover:text-destructive"
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Enhanced Message Input */}
            <div className="p-3 sm:p-4 border-t border-border bg-card/30 backdrop-blur-sm">
              <div className="relative bg-gradient-to-r from-background/80 via-muted/50 to-background/80 backdrop-blur-md rounded-2xl border border-border/50 shadow-lg">
                <div className="p-3 sm:p-4">
                  <div className="flex gap-2 sm:gap-3 items-end">
                    <div className="flex-1 relative">
                      <Textarea
                        placeholder={isAIChatActive ? "Ask AI anything..." : "Type your message..."}
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault()
                            isAIChatActive ? sendAIMessage() : sendMessage()
                          }
                        }}
                        className="min-h-[44px] max-h-32 resize-none border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-sm sm:text-base leading-relaxed placeholder:text-muted-foreground/60 pr-12"
                        style={{ paddingRight: "3rem" }}
                      />

                      <div className="absolute bottom-2 right-2 text-xs text-muted-foreground/50 font-medium">
                        {newMessage.length}/500
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-1 shrink-0">
                      <Button
                        onClick={isAIChatActive ? sendAIMessage : sendMessage}
                        disabled={!newMessage.trim()}
                        size="sm"
                        className="relative group h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-gradient-to-br from-primary via-primary to-secondary hover:from-primary/90 hover:via-primary/90 hover:to-secondary/90 shadow-lg hover:shadow-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed overflow-hidden"
                      >
                        <div
                          className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent 
                                        opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                        />

                        <Send
                          className="w-4 h-4 sm:w-5 sm:h-5 relative z-10 transition-all duration-300 
                                     group-hover:translate-x-0.5 group-hover:-translate-y-0.5
                                     group-active:translate-x-0 group-active:translate-y-0"
                        />
                      </Button>

                      <span className="text-xs text-muted-foreground/50 font-medium">Send</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
            <div className="text-center max-w-md mx-auto">
              <div className="lg:hidden mb-6">
                <Button
                  variant="outline"
                  onClick={() => setIsMobileSidebarOpen(true)}
                  className="w-full font-medium h-10 sm:h-11"
                >
                  <Menu className="w-4 h-4 mr-2" />
                  Open Menu
                </Button>
              </div>
              <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-4 sm:mb-6 bg-gradient-to-br from-primary/20 to-secondary/20 rounded-full flex items-center justify-center">
                <MessageCircle className="w-8 h-8 sm:w-10 sm:h-10 text-primary" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold mb-2 sm:mb-3 text-card-foreground">Welcome to ChatConnect</h3>
              <p className="text-muted-foreground mb-4 sm:mb-6 leading-relaxed text-sm sm:text-base">
                Select a group, start a private conversation, or chat with AI to begin messaging.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 justify-center">
                <Button onClick={createGroup} className="font-medium bg-primary hover:bg-primary/90 h-10 sm:h-11">
                  <Plus className="w-4 h-4 mr-2" />
                  Create New Group
                </Button>
                <Button
                  onClick={() => {
                    setIsAIChatActive(true)
                    setActiveGroup(null)
                    setActivePrivateChat(null)
                  }}
                  variant="outline"
                  className="font-medium h-10 sm:h-11"
                >
                  <Bot className="w-4 h-4 mr-2" />
                  Chat with AI
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
