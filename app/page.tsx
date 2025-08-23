"use client"

import type React from "react"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  MessageCircle,
  Users,
  Settings,
  Send,
  Plus,
  Copy,
  Check,
  Eye,
  EyeOff,
  UserX,
  Menu,
  X,
  Sun,
  Waves,
  Leaf,
  LogOut,
  Moon,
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

  if (!currentUser || !isLoggedIn) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 theme-blue:from-blue-50 theme-blue:to-blue-200 theme-green:from-green-50 theme-green:to-emerald-100 flex items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-md mx-auto">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-gradient-to-br from-blue-600 to-purple-600 theme-blue:from-blue-500 theme-blue:to-blue-700 theme-green:from-green-500 theme-green:to-emerald-600 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
              <div className="relative">
                <MessageCircle className="w-8 h-8 text-white" />
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-white rounded-full"></div>
              </div>
            </div>
            <CardTitle className="text-xl sm:text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 theme-blue:from-blue-600 theme-blue:to-blue-800 theme-green:from-green-600 theme-green:to-emerald-700 bg-clip-text text-transparent">
              let's Connect
            </CardTitle>
            <CardDescription className="text-sm sm:text-base">Connect with others in secure chat</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs value={authMode} onValueChange={(v) => setAuthMode(v as "login" | "register")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login" className="text-sm">
                  Login
                </TabsTrigger>
                <TabsTrigger value="register" className="text-sm">
                  Register
                </TabsTrigger>
              </TabsList>
              <TabsContent value="login" className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="username" className="text-sm">
                    Username
                  </Label>
                  <Input
                    id="username"
                    placeholder="Enter your username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="text-base" // Prevents zoom on iOS
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm">
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyPress={(e) => e.key === "Enter" && handleAuth()}
                      className="text-base pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
                <Button onClick={handleAuth} className="w-full">
                  Login
                </Button>
              </TabsContent>
              <TabsContent value="register" className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="new-username" className="text-sm">
                    Username
                  </Label>
                  <Input
                    id="new-username"
                    placeholder="Choose a username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="text-base"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-password" className="text-sm">
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Choose a password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="text-base pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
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
                    className="text-base"
                  />
                </div>
                <Button onClick={handleAuth} className="w-full">
                  Register
                </Button>
              </TabsContent>
            </Tabs>

            <Separator className="my-6" />

            <div className="space-y-4">
              <div className="text-center text-sm text-muted-foreground">Have an invite code?</div>
              <div className="flex gap-2">
                <Input
                  placeholder="Enter invite code"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  className="flex-1 text-base"
                />
                <Button onClick={joinGroup} variant="outline" className="shrink-0 bg-transparent">
                  Join
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (showProfile) {
    return (
      <div className="min-h-screen bg-background p-4 sm:p-6">
        <div className="max-w-2xl mx-auto">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg sm:text-xl">Profile Settings</CardTitle>
                <div className="flex items-center gap-2">
                  <select
                    value={theme}
                    onChange={(e) => changeTheme(e.target.value as "light" | "dark" | "blue" | "green")}
                    className="px-3 py-1 text-sm border rounded-md bg-background"
                  >
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                    <option value="blue">Ocean Blue</option>
                    <option value="green">Forest Green</option>
                  </select>
                  <Button variant="outline" onClick={() => setShowProfile(false)} size="sm">
                    <span className="hidden sm:inline">Back to Chat</span>
                    <span className="sm:hidden">Back</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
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
    <div className="min-h-screen bg-background flex relative">
      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setIsMobileSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <div
        className={`
        fixed lg:relative inset-y-0 left-0 z-50 lg:z-auto
        w-80 max-w-[85vw] sm:max-w-80 
        border-r bg-card flex flex-col
        transform transition-transform duration-200 ease-in-out lg:transform-none
        ${isMobileSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
      `}
      >
        <div className="p-4 border-b">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-blue-600 to-purple-600 theme-blue:from-blue-500 theme-blue:to-blue-700 theme-green:from-green-500 theme-green:to-emerald-600 rounded-lg flex items-center justify-center">
                <MessageCircle className="w-4 h-4 text-white" />
              </div>
              <h1 className="text-lg font-bold bg-gradient-to-r from-blue-600 to-purple-600 theme-blue:from-blue-600 theme-blue:to-blue-800 theme-green:from-green-600 theme-green:to-emerald-700 bg-clip-text text-transparent">
                Let's Connect
              </h1>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const themes: ("light" | "dark" | "blue" | "green")[] = ["light", "dark", "blue", "green"]
                  const currentIndex = themes.indexOf(theme)
                  const nextTheme = themes[(currentIndex + 1) % themes.length]
                  changeTheme(nextTheme)
                }}
                className="w-8 h-8 p-0"
              >
                {theme === "dark" ? (
                  <Sun className="w-4 h-4" />
                ) : theme === "blue" ? (
                  <Waves className="w-4 h-4" />
                ) : theme === "green" ? (
                  <Leaf className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowProfile(true)} className="w-8 h-8 p-0">
                <Settings className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={logout} className="w-8 h-8 p-0">
                <LogOut className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="lg:hidden w-8 h-8 p-0"
                onClick={() => setIsMobileSidebarOpen(false)}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            <div className="p-4">
              <div className="flex gap-2 mb-4">
                <Input
                  placeholder="Enter invite code"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  className="flex-1 text-base"
                  onKeyPress={(e) => e.key === "Enter" && joinGroup()}
                />
                <Button onClick={joinGroup} size="sm" className="shrink-0">
                  Join
                </Button>
              </div>
            </div>
            <ScrollArea className="flex-1">
              <div className="px-4 pb-4">
                <h3 className="text-sm font-semibold text-muted-foreground mb-2 flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  Your Groups ({userGroups.length})
                </h3>
                <div className="space-y-1">
                  {userGroups.map((group) => (
                    <div
                      key={group.id}
                      className={`p-3 rounded-lg cursor-pointer transition-colors ${
                        activeGroup === group.id && !activePrivateChat
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-accent"
                      }`}
                      onClick={() => {
                        setActiveGroup(group.id)
                        setActivePrivateChat(null)
                        setIsMobileSidebarOpen(false)
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate text-sm sm:text-base">{group.name}</p>
                          <p
                            className={`text-xs truncate ${
                              activeGroup === group.id && !activePrivateChat
                                ? "text-primary-foreground/70"
                                : "text-muted-foreground"
                            }`}
                          >
                            {group.members.length} members • {group.inviteCode}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <Separator className="my-4" />
                <h3 className="text-sm font-semibold text-muted-foreground mb-2 flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" />
                  Private Messages
                </h3>
                <div className="space-y-1">
                  {availableUsers.map((user) => (
                    <div
                      key={user.id}
                      className={`p-3 rounded-lg cursor-pointer transition-colors ${
                        activePrivateChat === user.id ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                      }`}
                      onClick={() => {
                        startPrivateChat(user.id)
                        setIsMobileSidebarOpen(false)
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <Avatar className="w-6 h-6 shrink-0">
                            <AvatarImage src={user.avatar || "/placeholder.svg"} />
                            <AvatarFallback className="text-xs">
                              {user.displayName.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate text-sm">{user.displayName}</p>
                            <p
                              className={`text-xs truncate ${
                                activePrivateChat === user.id ? "text-primary-foreground/70" : "text-muted-foreground"
                              }`}
                            >
                              @{user.username}
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0 shrink-0"
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleBlockUser(user.id)
                          }}
                        >
                          <UserX className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {activeGroupData || activePrivateChatUser ? (
            <>
              {/* Chat Header */}
              <div className="p-3 sm:p-4 border-b bg-card">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="lg:hidden shrink-0"
                      onClick={() => setIsMobileSidebarOpen(true)}
                    >
                      <Menu className="w-4 h-4" />
                    </Button>

                    {activePrivateChatUser ? (
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <Avatar className="w-8 h-8 shrink-0">
                          <AvatarImage src={activePrivateChatUser.avatar || "/placeholder.svg"} />
                          <AvatarFallback>{activePrivateChatUser.displayName.charAt(0).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <h2 className="text-base sm:text-lg font-semibold truncate">
                            {activePrivateChatUser.displayName}
                          </h2>
                          <p className="text-xs sm:text-sm text-muted-foreground truncate">
                            @{activePrivateChatUser.username}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-semibold truncate">{activeGroupData?.name}</h2>
                        <p className="text-xs sm:text-sm text-muted-foreground truncate">
                          {activeGroupData?.members.length} members • Invite code: {activeGroupData?.inviteCode}
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {activePrivateChatUser ? (
                      <Button variant="outline" size="sm" onClick={() => toggleBlockUser(activePrivateChatUser.id)}>
                        <UserX className="w-4 h-4 sm:mr-2" />
                        <span className="hidden sm:inline">Block User</span>
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => copyInviteCode(activeGroupData!.inviteCode)}>
                        {copiedCode === activeGroupData?.inviteCode ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span className="hidden sm:inline sm:ml-2">Share</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Messages */}
              <ScrollArea className="flex-1 p-3 sm:p-4">
                <div className="space-y-3 sm:space-y-4">
                  {(activePrivateChatUser ? privateChatMessages : groupMessages).length === 0 ? (
                    <div className="text-center text-muted-foreground py-8">
                      <MessageCircle className="w-12 h-12 sm:w-16 sm:h-16 mx-auto mb-4 opacity-50" />
                      <p className="text-sm sm:text-base">No messages yet. Start the conversation!</p>
                    </div>
                  ) : (
                    (activePrivateChatUser ? privateChatMessages : groupMessages).map((message) => {
                      const isPrivateMessage = "senderId" in message
                      const messageUserId = isPrivateMessage ? message.senderId : message.userId
                      const messageUser = allUsers.find((u) => u.id === messageUserId)

                      return (
                        <div key={message.id} className="flex gap-2 sm:gap-3">
                          <Avatar className="w-7 h-7 sm:w-8 sm:h-8 shrink-0">
                            {messageUserId === currentUser.id ? (
                              <>
                                <AvatarImage src={currentUser.avatar || "/placeholder.svg"} />
                                <AvatarFallback className="text-xs sm:text-sm">
                                  {currentUser.displayName.charAt(0).toUpperCase()}
                                </AvatarFallback>
                              </>
                            ) : (
                              <>
                                <AvatarImage src={messageUser?.avatar || "/placeholder.svg"} />
                                <AvatarFallback className="text-xs sm:text-sm">
                                  {messageUser?.displayName.charAt(0).toUpperCase() || "U"}
                                </AvatarFallback>
                              </>
                            )}
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-medium text-xs sm:text-sm truncate">
                                {messageUserId === currentUser.id
                                  ? "You"
                                  : messageUser?.displayName || `User ${messageUserId.slice(-4)}`}
                              </span>
                              <span className="text-xs text-muted-foreground shrink-0">
                                {new Date(message.timestamp).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                            <p className="text-sm sm:text-base break-words">{message.content}</p>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </ScrollArea>

              {/* Message Input */}
              <div className="p-3 sm:p-4 border-t bg-card">
                <div className="flex gap-2">
                  <Input
                    placeholder={
                      activePrivateChatUser ? `Message ${activePrivateChatUser.displayName}...` : "Type your message..."
                    }
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={(e) => e.key === "Enter" && sendMessage()}
                    className="flex-1 text-base" // Prevents zoom on iOS
                  />
                  <Button onClick={sendMessage} disabled={!newMessage.trim()} size="sm" className="shrink-0">
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-4">
              <div className="text-center max-w-sm mx-auto">
                <div className="lg:hidden mb-4">
                  <Button variant="outline" onClick={() => setIsMobileSidebarOpen(true)} className="w-full">
                    <Menu className="w-4 h-4 mr-2" />
                    Open Menu
                  </Button>
                </div>
                <MessageCircle className="w-12 h-12 sm:w-16 sm:h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
                <h3 className="text-base sm:text-lg font-semibold mb-2">Welcome to Let's Chat Groups</h3>
                <p className="text-sm sm:text-base text-muted-foreground mb-4">
                  Select a group or start a private chat to begin messaging
                </p>
                <Button onClick={createGroup} className="w-full sm:w-auto">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Group
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
