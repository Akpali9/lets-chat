"use client"

import type React from "react"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import {
  MessageSquare,
  Sun,
  Moon,
  X,
  Plus,
  Users,
  Settings,
  LogOut,
  Bot,
  Wifi,
  WifiOff,
  UserX,
  Menu,
  Hash,
  Search,
  MoreVertical,
  Edit2,
  Trash2,
  Send,
  Camera,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { RealtimeChannel } from "@supabase/supabase-js"

import { useChat } from "ai/react"

interface User {
  id: string
  username: string
  display_name: string
  avatar_url?: string
  bio?: string
  created_at: string
  updated_at: string
}

interface ChatGroup {
  id: string
  name: string
  description: string
  invite_code: string
  created_by: string
  created_at: string
  updated_at: string
}

interface Message {
  id: string
  content: string
  user_id: string
  group_id?: string
  recipient_id?: string
  message_type: "text" | "ai"
  created_at: string
  updated_at: string
  edited?: boolean
}

interface BlockedUser {
  id: string
  blocker_id: string
  blocked_id: string
  created_at: string
}

export default function ChatApp() {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [chatGroups, setChatGroups] = useState<ChatGroup[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [activeGroup, setActiveGroup] = useState<ChatGroup | null>(null)
  const [activePrivateChat, setActivePrivateChat] = useState<string | null>(null)
  const [newMessage, setNewMessage] = useState("")
  const [showProfile, setShowProfile] = useState(false)
  const [allUsers, setAllUsers] = useState<User[]>([])
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([])
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const { toast } = useToast()

  const [authMode, setAuthMode] = useState<"login" | "register">("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [username, setUsername] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [joinCode, setJoinCode] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [theme, setTheme] = useState<"light" | "dark">("light")
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>("default")

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editingContent, setEditingContent] = useState("")
  const [isAIChatActive, setIsAIChatActive] = useState(false)
  const [loading, setLoading] = useState(true)

  // Added real-time UI state management
  const [isConnected, setIsConnected] = useState(false)
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set())
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set())
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const [isTyping, setIsTyping] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const typingTimeoutRef = useRef<NodeJS.Timeout>()
  const lastSeenRef = useRef<Record<string, string>>({})
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const [profileForm, setProfileForm] = useState({
    displayName: currentUser?.display_name || "",
    bio: currentUser?.bio || "",
  })
  const [newGroupName, setNewGroupName] = useState("")
  const [newGroupDescription, setNewGroupDescription] = useState("")
  const [joinGroupCode, setJoinGroupCode] = useState("")
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [showJoinGroup, setShowJoinGroup] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  const supabase = createClient()
  const [messagesChannel, setMessagesChannel] = useState<RealtimeChannel | null>(null)
  const [groupsChannel, setGroupsChannel] = useState<RealtimeChannel | null>(null)
  // Added presence channel for online status and typing indicators
  const [presenceChannel, setPresenceChannel] = useState<RealtimeChannel | null>(null)

  const {
    messages: aiChatMessages,
    input: aiInput,
    handleInputChange: handleAiInputChange,
    handleSubmit: handleAiSubmit,
    isLoading: isAiLoading,
    setMessages: setAiChatMessages,
  } = useChat({
    api: "/api/chat",
    body: {
      userId: currentUser?.id,
      chatId: activePrivateChat || activeGroup?.id,
      chatType: activeGroup ? "group" : "private",
    },
    onFinish: (message) => {
      // AI response is automatically stored in database via API route
      toast({
        title: "AI Response",
        description: "AI has responded to your message",
      })
    },
    onError: (error) => {
      toast({
        title: "AI Error",
        description: "Failed to get AI response. Please try again.",
        variant: "destructive",
      })
    },
  })

  const [debugMode, setDebugMode] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<"connecting" | "connected" | "disconnected">("connecting")
  const [lastActivity, setLastActivity] = useState<string>("")

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    scrollToBottom()
  }, [messages, aiChatMessages])

  // Handle typing indicator timeout
  useEffect(() => {
    if (isTyping) {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current)
      }
      typingTimeoutRef.current = setTimeout(() => {
        setIsTyping(false)
        broadcastTyping(false)
      }, 3000)
    }
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current)
      }
    }
  }, [isTyping])

  useEffect(() => {
    const checkConnection = () => {
      if (isConnected && messagesChannel && groupsChannel) {
        setConnectionStatus("connected")
        setLastActivity(`Connected at ${new Date().toLocaleTimeString()}`)
      } else {
        setConnectionStatus("disconnected")
        setLastActivity(`Disconnected at ${new Date().toLocaleTimeString()}`)
      }
    }

    checkConnection()
    const interval = setInterval(checkConnection, 5000) // Check every 5 seconds

    return () => clearInterval(interval)
  }, [isConnected, messagesChannel, groupsChannel])

  useEffect(() => {
    if (debugMode) {
      console.log("[v0] Real-time Debug Mode Enabled")
      console.log("[v0] Connection Status:", connectionStatus)
      console.log("[v0] Messages Channel:", messagesChannel?.state)
      console.log("[v0] Groups Channel:", groupsChannel?.state)
      console.log("[v0] Presence Channel:", presenceChannel?.state)
      console.log("[v0] Online Users:", Array.from(onlineUsers))
      console.log("[v0] Typing Users:", Array.from(typingUsers))
      console.log("[v0] Unread Counts:", unreadCounts)
    }
  }, [
    debugMode,
    connectionStatus,
    messagesChannel,
    groupsChannel,
    presenceChannel,
    onlineUsers,
    typingUsers,
    unreadCounts,
  ])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  const broadcastTyping = (typing: boolean) => {
    if (!presenceChannel || !currentUser) return

    const channelId = activeGroup?.id || activePrivateChat
    if (!channelId) return

    presenceChannel.send({
      type: "broadcast",
      event: "typing",
      payload: {
        user_id: currentUser.id,
        user_name: currentUser.display_name,
        typing,
        channel_id: channelId,
      },
    })
  }

  const updateUnreadCount = (chatId: string, increment = true) => {
    setUnreadCounts((prev) => ({
      ...prev,
      [chatId]: increment ? (prev[chatId] || 0) + 1 : 0,
    }))
  }

  const markAsRead = (chatId: string) => {
    setUnreadCounts((prev) => ({
      ...prev,
      [chatId]: 0,
    }))
    lastSeenRef.current[chatId] = new Date().toISOString()
  }

  useEffect(() => {
    initializeApp()
    return () => {
      // Cleanup subscriptions
      messagesChannel?.unsubscribe()
      groupsChannel?.unsubscribe()
      presenceChannel?.unsubscribe()
    }
  }, [])

  const initializeApp = async () => {
    try {
      // Check for existing session
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (session?.user) {
        await loadUserData(session.user.id)
        setIsLoggedIn(true)
        setupRealtimeSubscriptions()
        setIsConnected(true)
      }

      // Load theme
      const savedTheme = localStorage.getItem("realtime_chat_db_theme") as "light" | "dark"
      if (savedTheme) {
        setTheme(savedTheme)
        applyTheme(savedTheme)
      }

      // Request notification permission
      if ("Notification" in window) {
        const permission = await Notification.requestPermission()
        setNotificationPermission(permission)
      }
    } catch (error) {
      console.error("Error initializing app:", error)
      setIsConnected(false)
    } finally {
      setLoading(false)
    }
  }

  const loadUserData = async (userId: string) => {
    try {
      // Load current user profile
      const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).single()

      if (profile) {
        setCurrentUser(profile)
        setProfileForm({
          displayName: profile.display_name || "",
          bio: profile.bio || "",
        })
      }

      // Load all users
      const { data: users } = await supabase.from("profiles").select("*").order("created_at", { ascending: false })

      if (users) {
        setAllUsers(users)
      }

      // Load user's groups
      const { data: userGroups } = await supabase
        .from("group_members")
        .select(`
          chat_groups (
            id, name, description, invite_code, created_by, created_at, updated_at
          )
        `)
        .eq("user_id", userId)

      if (userGroups) {
        const groups = userGroups.map((ug) => ug.chat_groups).filter(Boolean)
        setChatGroups(groups as ChatGroup[])
      }

      // Load blocked users
      const { data: blocked } = await supabase.from("blocked_users").select("*").eq("blocker_id", userId)

      if (blocked) {
        setBlockedUsers(blocked)
      }

      // Load messages for active group/chat
      if (activeGroup) {
        loadMessages()
      }
    } catch (error) {
      console.error("Error loading user data:", error)
    }
  }

  const setupRealtimeSubscriptions = () => {
    if (!currentUser) return

    // Subscribe to messages
    const msgChannel = supabase
      .channel("messages")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const newMessage = payload.new as Message
            // Added smooth animation for new messages
            setMessages((prev) => {
              const updated = [...prev, newMessage]
              // Update unread count if not in active chat
              const chatId = newMessage.group_id || newMessage.recipient_id || newMessage.user_id
              if (chatId !== activeGroup?.id && chatId !== activePrivateChat && newMessage.user_id !== currentUser.id) {
                updateUnreadCount(chatId)
              }
              return updated
            })

            // Show notification if not from current user
            if (newMessage.user_id !== currentUser.id) {
              showMessageNotification(newMessage)
            }
          } else if (payload.eventType === "UPDATE") {
            const updatedMessage = payload.new as Message
            setMessages((prev) => prev.map((msg) => (msg.id === updatedMessage.id ? updatedMessage : msg)))
          } else if (payload.eventType === "DELETE") {
            const deletedMessage = payload.old as Message
            setMessages((prev) => prev.filter((msg) => msg.id !== deletedMessage.id))
          }
        },
      )
      .subscribe((status) => {
        setIsConnected(status === "SUBSCRIBED")
      })

    // Subscribe to groups
    const grpChannel = supabase
      .channel("groups")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_groups",
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const newGroup = payload.new as ChatGroup
            setChatGroups((prev) => [...prev, newGroup])
          } else if (payload.eventType === "UPDATE") {
            const updatedGroup = payload.new as ChatGroup
            setChatGroups((prev) => prev.map((group) => (group.id === updatedGroup.id ? updatedGroup : group)))
          }
        },
      )
      .subscribe()

    // Added presence channel for typing indicators and online status
    const presChannel = supabase
      .channel("presence")
      .on("presence", { event: "sync" }, () => {
        const state = presChannel.presenceState()
        const online = new Set<string>()
        Object.values(state).forEach((presences: any) => {
          presences.forEach((presence: any) => {
            online.add(presence.user_id)
          })
        })
        setOnlineUsers(online)
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload.user_id !== currentUser.id) {
          setTypingUsers((prev) => {
            const updated = new Set(prev)
            if (payload.typing) {
              updated.add(payload.user_id)
            } else {
              updated.delete(payload.user_id)
            }
            return updated
          })

          // Clear typing indicator after 5 seconds
          setTimeout(() => {
            setTypingUsers((prev) => {
              const updated = new Set(prev)
              updated.delete(payload.user_id)
              return updated
            })
          }, 5000)
        }
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await presChannel.track({
            user_id: currentUser.id,
            user_name: currentUser.display_name,
            online_at: new Date().toISOString(),
          })
        }
      })

    setMessagesChannel(msgChannel)
    setGroupsChannel(grpChannel)
    setPresenceChannel(presChannel)
  }

  const loadMessages = async () => {
    if (!currentUser) return

    try {
      let query = supabase
        .from("messages")
        .select(`
          *,
          profiles!messages_user_id_fkey (
            id, username, display_name, avatar_url
          )
        `)
        .order("created_at", { ascending: true })

      if (activeGroup) {
        query = query.eq("group_id", activeGroup.id)
        markAsRead(activeGroup.id)
      } else if (activePrivateChat) {
        query = query.or(
          `and(user_id.eq.${currentUser.id},recipient_id.eq.${activePrivateChat}),and(user_id.eq.${activePrivateChat},recipient_id.eq.${currentUser.id})`,
        )
        markAsRead(activePrivateChat)
      }

      const { data: msgs } = await query

      if (msgs) {
        setMessages(msgs)
      }
    } catch (error) {
      console.error("Error loading messages:", error)
    }
  }

  const handleAuth = async () => {
    if (!email.trim() || !password.trim()) {
      toast({
        title: "Missing Information",
        description: "Please fill in all required fields",
        variant: "destructive",
      })
      return
    }

    try {
      if (authMode === "register") {
        if (!username.trim() || !displayName.trim()) {
          toast({
            title: "Missing Information",
            description: "Please fill in all required fields",
            variant: "destructive",
          })
          return
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || window.location.origin,
            data: {
              username,
              display_name: displayName,
            },
          },
        })

        if (error) throw error

        toast({
          title: "Registration Successful!",
          description: "Please check your email to confirm your account.",
        })
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })

        if (error) throw error

        if (data.user) {
          await loadUserData(data.user.id)
          setIsLoggedIn(true)
          setupRealtimeSubscriptions()

          toast({
            title: "Welcome back!",
            description: "You've successfully logged in.",
          })
        }
      }
    } catch (error: any) {
      toast({
        title: "Authentication Error",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const logout = async () => {
    try {
      await supabase.auth.signOut()

      // Cleanup subscriptions
      messagesChannel?.unsubscribe()
      groupsChannel?.unsubscribe()
      presenceChannel?.unsubscribe()

      // Reset state
      setCurrentUser(null)
      setIsLoggedIn(false)
      setChatGroups([])
      setMessages([])
      setAllUsers([])
      setBlockedUsers([])
      setActiveGroup(null)
      setActivePrivateChat(null)
      setIsConnected(false)

      toast({
        title: "Logged Out",
        description: "You've been successfully logged out.",
      })
    } catch (error: any) {
      toast({
        title: "Logout Error",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const sendMessage = async () => {
    if (!currentUser || !newMessage.trim()) return

    try {
      const messageData = {
        content: newMessage.trim(),
        user_id: currentUser.id,
        message_type: isAIChatActive ? "ai" : "text",
        ...(activeGroup ? { group_id: activeGroup.id } : { recipient_id: activePrivateChat }),
      }

      const { error } = await supabase.from("messages").insert([messageData])

      if (error) throw error

      setNewMessage("")
      // Stop typing indicator when message is sent
      setIsTyping(false)
      broadcastTyping(false)

      if (isAIChatActive) {
        // Add user message to AI chat
        const userMessage = {
          id: Date.now().toString(),
          role: "user" as const,
          content: messageData.content,
        }

        setAiChatMessages((prev) => [...prev, userMessage])

        // Trigger AI response via useChat hook
        handleAiSubmit(new Event("submit") as any, {
          data: { content: messageData.content },
        })
      }
    } catch (error: any) {
      toast({
        title: "Error Sending Message",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  // Handle typing indicator on input change
  const handleMessageInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNewMessage(e.target.value)

    if (!isTyping && e.target.value.trim()) {
      setIsTyping(true)
      broadcastTyping(true)
    } else if (isTyping && !e.target.value.trim()) {
      setIsTyping(false)
      broadcastTyping(false)
    }
  }

  const startAIChat = () => {
    setIsAIChatActive(true)
    setActiveGroup(null)
    setActivePrivateChat(null)

    // Initialize AI chat with welcome message if empty
    if (aiChatMessages.length === 0) {
      setAiChatMessages([
        {
          id: "welcome",
          role: "assistant",
          content: `Hello ${currentUser?.display_name}! I'm your AI assistant. How can I help you today?`,
        },
      ])
    }
  }

  const createGroup = async () => {
    if (!currentUser) return

    try {
      const groupData = {
        name: newGroupName.trim(),
        description: newGroupDescription.trim(),
        invite_code: Math.random().toString(36).substring(2, 8).toUpperCase(),
        created_by: currentUser.id,
      }

      const { data: newGroup, error: groupError } = await supabase
        .from("chat_groups")
        .insert([groupData])
        .select()
        .single()

      if (groupError) throw groupError

      // Add creator as member
      const { error: memberError } = await supabase.from("group_members").insert([
        {
          group_id: newGroup.id,
          user_id: currentUser.id,
        },
      ])

      if (memberError) throw memberError

      setActiveGroup(newGroup)
      setActivePrivateChat(null)
      setShowCreateGroup(false)
      setNewGroupName("")
      setNewGroupDescription("")

      toast({
        title: "Group Created!",
        description: `${newGroupName} has been created. Share the invite code: ${newGroup.invite_code}`,
      })
    } catch (error: any) {
      toast({
        title: "Error Creating Group",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const joinGroup = async () => {
    if (!currentUser || !joinGroupCode.trim()) return

    try {
      const { data: group, error: groupError } = await supabase
        .from("chat_groups")
        .select("*")
        .eq("invite_code", joinGroupCode.trim().toUpperCase())
        .single()

      if (groupError || !group) {
        toast({
          title: "Invalid Code",
          description: "The invite code you entered is not valid.",
          variant: "destructive",
        })
        return
      }

      // Check if already a member
      const { data: existingMember } = await supabase
        .from("group_members")
        .select("*")
        .eq("group_id", group.id)
        .eq("user_id", currentUser.id)
        .single()

      if (existingMember) {
        toast({
          title: "Already a Member",
          description: "You're already a member of this group.",
        })
        setActiveGroup(group)
        setActivePrivateChat(null)
        setShowJoinGroup(false)
        return
      }

      // Add user as member
      const { error: memberError } = await supabase.from("group_members").insert([
        {
          group_id: group.id,
          user_id: currentUser.id,
        },
      ])

      if (memberError) throw memberError

      setActiveGroup(group)
      setActivePrivateChat(null)
      setShowJoinGroup(false)
      setJoinGroupCode("")

      toast({
        title: "Joined Group!",
        description: `You've successfully joined ${group.name}`,
      })
    } catch (error: any) {
      toast({
        title: "Error Joining Group",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const toggleBlockUser = async (userId: string) => {
    if (!currentUser) return

    try {
      const isBlocked = blockedUsers.some((bu) => bu.blocked_id === userId)

      if (isBlocked) {
        // Unblock user
        const { error } = await supabase
          .from("blocked_users")
          .delete()
          .eq("blocker_id", currentUser.id)
          .eq("blocked_id", userId)

        if (error) throw error

        setBlockedUsers((prev) => prev.filter((bu) => bu.blocked_id !== userId))
      } else {
        // Block user
        const { error } = await supabase.from("blocked_users").insert([
          {
            blocker_id: currentUser.id,
            blocked_id: userId,
          },
        ])

        if (error) throw error

        const newBlock: BlockedUser = {
          id: Date.now().toString(),
          blocker_id: currentUser.id,
          blocked_id: userId,
          created_at: new Date().toISOString(),
        }
        setBlockedUsers((prev) => [...prev, newBlock])

        // Close private chat if blocking the user we're chatting with
        if (activePrivateChat === userId) {
          setActivePrivateChat(null)
          setActiveGroup(null)
        }
      }

      const blockedUser = allUsers.find((u) => u.id === userId)
      toast({
        title: isBlocked ? "User Unblocked" : "User Blocked",
        description: `${blockedUser?.display_name || "User"} has been ${isBlocked ? "unblocked" : "blocked"}`,
      })
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  // Load messages when active chat changes
  useEffect(() => {
    if (currentUser && (activeGroup || activePrivateChat)) {
      loadMessages()
    }
  }, [activeGroup, activePrivateChat, currentUser])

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

  const startPrivateChat = (userId: string) => {
    setActivePrivateChat(userId)
    setActiveGroup(null)
    setIsAIChatActive(false)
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

  const updateProfile = () => {}

  const handleAvatarUpload = (event: React.ChangeEvent<HTMLInputElement>) => {}

  const removeAvatar = () => {}

  const applyTheme = (newTheme: "light" | "dark") => {
    document.documentElement.className = newTheme
  }

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light"
    setTheme(newTheme)
    applyTheme(newTheme)
    localStorage.setItem("realtime_chat_db_theme", newTheme)
  }

  const activeGroupData = chatGroups.find((g) => g.id === activeGroup?.id)
  const groupMessages = messages.filter((m) => m.group_id === activeGroup?.id)
  const userGroups = chatGroups.filter((g) => currentUser && g.created_by === currentUser.id)

  const displayMessages = isAIChatActive
    ? aiChatMessages.map((msg) => ({
        id: msg.id,
        content: msg.content,
        user_id: msg.role === "user" ? currentUser?.id : "ai-assistant",
        message_type: "ai" as const,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }))
    : activeGroup
      ? messages.filter((m) => m.group_id === activeGroup.id)
      : activePrivateChat
        ? messages
            .filter(
              (m) =>
                (m.user_id === currentUser?.id && m.recipient_id === activePrivateChat) ||
                (m.user_id === activePrivateChat && m.recipient_id === currentUser?.id),
            )
            .filter((m) => !blockedUsers.some((bu) => bu.blocked_id === m.user_id))
        : []

  const availableUsers = allUsers.filter(
    (user) => user.id !== currentUser?.id && !blockedUsers.some((bu) => bu.blocked_id === user.id),
  )
  const activePrivateChatUser = allUsers.find((u) => u.id === activePrivateChat)

  const showMessageNotification = (message: Message) => {
    if (notificationPermission === "granted") {
      const sender = allUsers.find((u) => u.id === message.user_id)
      showNotification(
        `New message from ${sender?.display_name || "Unknown User"}`,
        message.content.length > 50 ? message.content.substring(0, 50) + "..." : message.content,
        sender?.avatar_url,
      )
    }
  }

  const startEditingMessage = (message: Message) => {
    setEditingMessageId(message.id)
    setEditingContent(message.content)
  }

  const saveEditedMessage = async () => {
    if (!currentUser || !editingMessageId || !editingContent.trim()) return

    try {
      const { error } = await supabase
        .from("messages")
        .update({ content: editingContent.trim(), edited: true })
        .eq("id", editingMessageId)

      if (error) throw error

      setEditingMessageId(null)
      setEditingContent("")

      toast({
        title: "Message Updated",
        description: "Your message has been updated successfully",
      })
    } catch (error: any) {
      toast({
        title: "Error Updating Message",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const deleteMessage = async (messageId: string) => {
    if (!currentUser) return

    try {
      const { error } = await supabase.from("messages").delete().eq("id", messageId)

      if (error) throw error

      toast({
        title: "Message Deleted",
        description: "Your message has been deleted successfully",
      })
    } catch (error: any) {
      toast({
        title: "Error Deleting Message",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const currentMessages = isAIChatActive ? aiChatMessages : messages

  const sendAIMessage = async () => {
    if (!currentUser || !newMessage.trim()) return

    try {
      const messageData = {
        content: newMessage.trim(),
        user_id: currentUser.id,
        message_type: "ai" as const,
        ...(activeGroup ? { group_id: activeGroup.id } : { recipient_id: activePrivateChat }),
      }

      // Add user message to AI chat
      const userMessage = {
        id: Date.now().toString(),
        role: "user" as const,
        content: messageData.content,
      }
      setAiChatMessages((prev) => [...prev, userMessage])

      setNewMessage("")

      // Trigger AI response via useChat hook
      handleAiSubmit(new Event("submit") as any, {
        data: { content: messageData.content },
      })
    } catch (error: any) {
      toast({
        title: "Error Sending Message",
        description: error.message,
        variant: "destructive",
      })
    }
  }

  const handleTyping = () => {
    if (!isTyping && newMessage.trim()) {
      setIsTyping(true)
      broadcastTyping(true)
    } else if (isTyping && !newMessage.trim()) {
      setIsTyping(false)
      broadcastTyping(false)
    }
  }

  return (
    <div className={`min-h-screen bg-background text-foreground ${theme}`}>
      <div className="flex h-screen">
        {/* Mobile sidebar overlay */}
        {isMobileSidebarOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setIsMobileSidebarOpen(false)} />
        )}

        {/* Sidebar */}
        <div
          className={`
          ${isMobileSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
          fixed lg:static inset-y-0 left-0 z-50 w-80 bg-card border-r border-border/50 
          transition-transform duration-300 ease-in-out flex flex-col
        `}
        >
          {/* Sidebar Header */}
          <div className="p-4 border-b border-border/50 bg-card/80 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-10 h-10 bg-gradient-to-br from-primary to-primary/80 rounded-xl flex items-center justify-center shadow-lg">
                    <MessageSquare className="w-5 h-5 text-primary-foreground" />
                  </div>
                  {/* Added connection status indicator */}
                  <div
                    className={`absolute -top-1 -right-1 w-3 h-3 rounded-full ${isConnected ? "bg-green-500" : "bg-red-500"} ${isConnected ? "animate-pulse" : ""}`}
                  ></div>
                </div>
                <div>
                  <h1 className="text-lg font-bold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                    ChatConnect
                  </h1>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                    {isConnected ? "Connected" : "Disconnected"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={toggleTheme} className="w-8 h-8 p-0 hover:bg-accent/50">
                  {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="w-8 h-8 p-0 lg:hidden hover:bg-accent/50"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* User Profile Section */}
            <div className="flex items-center gap-3 p-3 bg-background/50 rounded-xl border border-border/30">
              <div className="relative">
                <Avatar className="w-10 h-10 ring-2 ring-primary/20">
                  <AvatarImage src={currentUser?.avatar_url || "/placeholder.svg"} />
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                    {currentUser?.display_name?.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-background"></div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{currentUser?.display_name}</p>
                <p className="text-xs text-muted-foreground truncate">@{currentUser?.username}</p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowProfile(true)}
                  className="w-8 h-8 p-0 hover:bg-accent/50"
                >
                  <Settings className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={logout}
                  className="w-8 h-8 p-0 hover:bg-destructive/10 hover:text-destructive"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="p-4 space-y-3">
            <Button
              variant={isAIChatActive ? "default" : "outline"}
              onClick={startAIChat}
              className="w-full justify-start gap-3 h-11 font-medium transition-all hover:scale-[1.02]"
            >
              <Bot className="w-5 h-5" />
              <span>AI Assistant</span>
              {isAiLoading && <div className="w-2 h-2 bg-current rounded-full animate-pulse ml-auto" />}
            </Button>

            {/* Group Actions */}
            <div className="flex gap-2">
              <Button
                onClick={() => setShowCreateGroup(true)}
                variant="outline"
                className="flex-1 gap-2 h-10 bg-transparent"
              >
                <Plus className="w-4 h-4" />
                Create
              </Button>
              <div className="flex gap-1 flex-1">
                <Input
                  placeholder="Enter code"
                  value={joinGroupCode}
                  onChange={(e) => setJoinGroupCode(e.target.value.toUpperCase())}
                  className="h-10 text-sm"
                />
                <Button onClick={joinGroup} size="sm" className="px-3 h-10">
                  Join
                </Button>
              </div>
            </div>
          </div>

          {/* Chat Groups */}
          <div className="flex-1 overflow-hidden">
            <div className="px-4 pb-2">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Groups ({chatGroups.length})
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto px-4 space-y-1">
              {chatGroups.map((group) => (
                <Button
                  key={group.id}
                  variant={activeGroup?.id === group.id ? "default" : "ghost"}
                  onClick={() => {
                    setActiveGroup(group)
                    setActivePrivateChat(null)
                    setIsAIChatActive(false)
                    setIsMobileSidebarOpen(false)
                  }}
                  className="w-full justify-start gap-3 h-12 font-medium transition-all hover:scale-[1.01] relative"
                >
                  <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <Users className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 text-left min-w-0">
                    <p className="truncate">{group.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{group.description}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant="secondary" className="text-xs">
                      {group.invite_code}
                    </Badge>
                    {/* Added unread message count */}
                    {unreadCounts[group.id] > 0 && (
                      <Badge variant="destructive" className="text-xs min-w-[20px] h-5 rounded-full">
                        {unreadCounts[group.id]}
                      </Badge>
                    )}
                  </div>
                </Button>
              ))}
            </div>
          </div>

          {/* Private Chats */}
          <div className="border-t border-border/50">
            <div className="px-4 py-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Users ({availableUsers.length})
              </h3>
            </div>
            <div className="max-h-48 overflow-y-auto px-4 pb-4 space-y-1">
              {availableUsers.map((user) => (
                <div key={user.id} className="flex items-center gap-2">
                  <Button
                    variant={activePrivateChat === user.id ? "default" : "ghost"}
                    onClick={() => startPrivateChat(user.id)}
                    className="flex-1 justify-start gap-3 h-10 font-medium transition-all hover:scale-[1.01] relative"
                  >
                    <div className="relative">
                      <Avatar className="w-6 h-6">
                        <AvatarImage src={user.avatar_url || undefined} alt={user.display_name} />
                        <AvatarFallback className="text-xs bg-primary/10 text-primary">
                          {user.display_name.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-background rounded-full"></div>
                    </div>
                    <div className="flex-1 text-left">
                      <div className="text-sm font-medium">{user.display_name}</div>
                      {typingUsers[user.id] && (
                        <div className="text-xs text-muted-foreground flex items-center gap-1">
                          <div className="flex gap-0.5">
                            <div className="w-1 h-1 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                            <div className="w-1 h-1 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                            <div className="w-1 h-1 bg-primary rounded-full animate-bounce"></div>
                          </div>
                          typing...
                        </div>
                      )}
                    </div>
                    {unreadCounts[`private_${user.id}`] > 0 && (
                      <Badge variant="destructive" className="text-xs min-w-[20px] h-5 rounded-full">
                        {unreadCounts[`private_${user.id}`]}
                      </Badge>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleBlockUser(user.id)}
                    className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                  >
                    <UserX className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-border/50">
            <div className="px-4 py-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">AI Assistant</h3>
            </div>
            <div className="px-4 pb-4">
              <Button
                variant={isAIChatActive ? "default" : "ghost"}
                onClick={startAIChat}
                className="w-full justify-start gap-3 h-10 font-medium transition-all hover:scale-[1.01]"
              >
                <div className="w-6 h-6 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center">
                  <Bot className="w-4 h-4 text-white" />
                </div>
                <span>Chat with AI</span>
                <div className="ml-auto w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              </Button>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-border/50">
          <div className="flex items-center gap-2">
            {/* Connection Status Indicator */}
            <div
              className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium ${
                connectionStatus === "connected"
                  ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                  : connectionStatus === "connecting"
                    ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                    : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
              }`}
            >
              <div
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === "connected"
                    ? "bg-green-500 animate-pulse"
                    : connectionStatus === "connecting"
                      ? "bg-yellow-500 animate-spin"
                      : "bg-red-500"
                }`}
              ></div>
              {connectionStatus === "connected"
                ? "Live"
                : connectionStatus === "connecting"
                  ? "Connecting..."
                  : "Offline"}
            </div>

            {/* Debug Toggle */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDebugMode(!debugMode)}
              className={`text-xs ${debugMode ? "bg-primary/10 text-primary" : ""}`}
            >
              Debug
            </Button>
          </div>

          <Button variant="ghost" onClick={toggleTheme} className="w-full justify-start gap-3 h-10 font-medium">
            {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
          </Button>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col bg-background/50 backdrop-blur-sm">
        {/* Chat Header */}
        <div className="h-16 border-b border-border/50 bg-card/80 backdrop-blur-sm flex items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => setIsMobileMenuOpen(true)} className="md:hidden">
              <Menu className="w-5 h-5" />
            </Button>

            {isAIChatActive ? (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">AI Assistant</h2>
                  <p className="text-sm text-muted-foreground">Always ready to help</p>
                </div>
              </div>
            ) : activeGroup ? (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Hash className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">{activeGroup.name}</h2>
                  <p className="text-sm text-muted-foreground">{activeGroup.members?.length || 0} members</p>
                </div>
              </div>
            ) : activePrivateChat ? (
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Avatar className="w-8 h-8">
                    <AvatarImage
                      src={activePrivateChatUser?.avatar_url || undefined}
                      alt={activePrivateChatUser?.display_name}
                    />
                    <AvatarFallback className="bg-primary/10 text-primary">
                      {activePrivateChatUser?.display_name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-background rounded-full"></div>
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">{activePrivateChatUser?.display_name}</h2>
                  {typingUsers[activePrivateChat] ? (
                    <p className="text-sm text-muted-foreground flex items-center gap-1">
                      <div className="flex gap-0.5">
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce"></div>
                      </div>
                      typing...
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">Online</p>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <h2 className="font-semibold text-foreground">Welcome to ChatConnect</h2>
                <p className="text-sm text-muted-foreground">Select a chat to start messaging</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {(activeGroup || activePrivateChat) && !isAIChatActive && (
              <>
                <Button variant="ghost" size="sm">
                  <Search className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm">
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </>
            )}

            <Button variant="ghost" size="sm" onClick={() => setShowProfile(true)} className="relative">
              <Avatar className="w-6 h-6">
                <AvatarImage src={currentUser?.avatar_url || undefined} alt={currentUser?.display_name} />
                <AvatarFallback className="text-xs bg-primary/10 text-primary">
                  {currentUser?.display_name?.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </Button>
          </div>
        </div>

        {/* Messages Area */}
        <div
          ref={messagesEndRef}
          className="flex-1 overflow-y-auto p-6 space-y-4 scroll-smooth"
          style={{ scrollBehavior: "smooth" }}
        >
          {currentMessages.map((message, index) => {
            const isOwn = message.user_id === currentUser?.id
            const isAI = message.user_id === "ai-assistant"
            const showAvatar = index === 0 || currentMessages[index - 1]?.user_id !== message.user_id

            return (
              <div
                key={message.id}
                className={`flex gap-3 group animate-in slide-in-from-bottom-2 duration-300 ${
                  isOwn ? "flex-row-reverse" : "flex-row"
                }`}
                style={{ animationDelay: `${index * 50}ms` }}
              >
                {showAvatar && (
                  <div className="flex-shrink-0">
                    {isAI ? (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center">
                        <Bot className="w-4 h-4 text-white" />
                      </div>
                    ) : (
                      <Avatar className="w-8 h-8">
                        <AvatarImage
                          src={message.profiles?.avatar_url || undefined}
                          alt={message.profiles?.display_name}
                        />
                        <AvatarFallback className="bg-primary/10 text-primary text-sm">
                          {message.profiles?.display_name?.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    )}
                  </div>
                )}

                <div
                  className={`flex-1 max-w-[70%] ${!showAvatar ? "ml-11" : ""} ${isOwn && !showAvatar ? "mr-11" : ""}`}
                >
                  {showAvatar && (
                    <div className={`flex items-center gap-2 mb-1 ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
                      <span className="text-sm font-semibold text-foreground">
                        {isAI ? "AI Assistant" : message.profiles?.display_name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(message.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  )}

                  <div
                    className={`rounded-2xl px-4 py-2 relative group/message transition-all hover:shadow-md ${
                      isOwn
                        ? "bg-primary text-primary-foreground ml-auto"
                        : isAI
                          ? "bg-gradient-to-r from-purple-100 to-pink-100 dark:from-purple-900/30 dark:to-pink-900/30 text-foreground border border-purple-200 dark:border-purple-800"
                          : "bg-muted text-foreground"
                    }`}
                  >
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>

                    <div
                      className={`absolute top-1 opacity-0 group-hover/message:opacity-100 transition-opacity ${
                        isOwn ? "-left-20" : "-right-20"
                      }`}
                    >
                      <div className="flex items-center gap-1 bg-background border border-border rounded-lg p-1 shadow-lg">
                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                          <MessageSquare className="w-3 h-3" />
                        </Button>
                        {isOwn && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 w-6 p-0"
                              onClick={() => startEditingMessage(message)}
                            >
                              <Edit2 className="w-3 h-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 w-6 p-0 text-destructive hover:text-destructive"
                              onClick={() => deleteMessage(message.id)}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}

          {isAiLoading && (
            <div className="flex gap-3 animate-in slide-in-from-bottom-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="bg-gradient-to-r from-purple-100 to-pink-100 dark:from-purple-900/30 dark:to-pink-900/30 rounded-2xl px-4 py-2 border border-purple-200 dark:border-purple-800">
                <div className="flex items-center gap-1">
                  <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                  <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                  <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce"></div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Message Input */}
        <div className="border-t border-border/50 bg-card/80 backdrop-blur-sm p-4">
          <div className="relative">
            <div className="bg-background/80 backdrop-blur-sm border border-border/50 rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary/50">
              <div className="flex items-end gap-3 p-4">
                <div className="flex-1 relative">
                  <textarea
                    ref={textareaRef}
                    value={newMessage}
                    onChange={handleMessageInputChange}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault()
                        if (isAIChatActive) {
                          sendAIMessage()
                        } else {
                          sendMessage()
                        }
                      }
                    }}
                    placeholder={
                      isAIChatActive
                        ? "Ask AI anything..."
                        : activeGroup
                          ? `Message #${activeGroup.name}`
                          : activePrivateChat
                            ? `Message ${activePrivateChatUser?.display_name}`
                            : "Select a chat to start messaging..."
                    }
                    className="w-full bg-transparent border-0 outline-none resize-none text-sm leading-relaxed placeholder:text-muted-foreground/60 min-h-[20px] max-h-32"
                    style={{ height: "auto" }}
                    disabled={!activeGroup && !activePrivateChat && !isAIChatActive}
                    rows={1}
                  />

                  <div className="absolute bottom-1 right-1 text-xs text-muted-foreground/50">
                    {newMessage.length}/1000
                  </div>
                </div>

                <Button
                  onClick={isAIChatActive ? sendAIMessage : sendMessage}
                  disabled={
                    !newMessage.trim() || (!activeGroup && !activePrivateChat && !isAIChatActive) || isAiLoading
                  }
                  className="h-10 w-10 rounded-xl bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {isAiLoading ? (
                    <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 text-primary-foreground" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div
            className="w-80 h-full bg-card border-r border-border shadow-2xl animate-in slide-in-from-left duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile sidebar content - same as desktop sidebar */}
            <div className="h-full flex flex-col">
              {/* Header */}
              <div className="h-16 border-b border-border/50 bg-card/80 backdrop-blur-sm flex items-center justify-between px-6">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary via-primary/80 to-primary/60 flex items-center justify-center shadow-lg">
                    <MessageSquare className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div>
                    <h1 className="text-lg font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
                      ChatConnect
                    </h1>
                    <p className="text-xs text-muted-foreground">Real-time messaging</p>
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setIsMobileMenuOpen(false)}>
                  <X className="w-5 h-5" />
                </Button>
              </div>

              {/* Rest of sidebar content */}
              <div className="flex-1 overflow-y-auto">
                {/* Groups section */}
                <div className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                      Groups ({chatGroups.length})
                    </h3>
                    <Button variant="ghost" size="sm" onClick={() => setShowCreateGroup(true)} className="h-6 w-6 p-0">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                  <div className="space-y-1">
                    {chatGroups.map((group) => (
                      <Button
                        key={group.id}
                        variant={activeGroup?.id === group.id ? "default" : "ghost"}
                        onClick={() => {
                          setActiveGroup(group)
                          setActivePrivateChat(null)
                          setIsAIChatActive(false)
                          setIsMobileMenuOpen(false)
                        }}
                        className="w-full justify-start gap-3 h-10 font-medium transition-all hover:scale-[1.01]"
                      >
                        <div className="w-6 h-6 rounded bg-primary/10 flex items-center justify-center">
                          <Hash className="w-4 h-4 text-primary" />
                        </div>
                        <span className="flex-1 text-left truncate">{group.name}</span>
                        <div className="flex items-center gap-1">
                          <Badge variant="secondary" className="text-xs">
                            {group.invite_code}
                          </Badge>
                          {unreadCounts[group.id] > 0 && (
                            <Badge variant="destructive" className="text-xs min-w-[20px] h-5 rounded-full">
                              {unreadCounts[group.id]}
                            </Badge>
                          )}
                        </div>
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Users section */}
                <div className="border-t border-border/50">
                  <div className="px-4 py-3">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                      Users ({availableUsers.length})
                    </h3>
                  </div>
                  <div className="max-h-48 overflow-y-auto px-4 pb-4 space-y-1">
                    {availableUsers.map((user) => (
                      <div key={user.id} className="flex items-center gap-2">
                        <Button
                          variant={activePrivateChat === user.id ? "default" : "ghost"}
                          onClick={() => {
                            startPrivateChat(user.id)
                            setIsMobileMenuOpen(false)
                          }}
                          className="flex-1 justify-start gap-3 h-10 font-medium transition-all hover:scale-[1.01] relative"
                        >
                          <div className="relative">
                            <Avatar className="w-6 h-6">
                              <AvatarImage src={user.avatar_url || undefined} alt={user.display_name} />
                              <AvatarFallback className="text-xs bg-primary/10 text-primary">
                                {user.display_name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-background rounded-full"></div>
                          </div>
                          <div className="flex-1 text-left">
                            <div className="text-sm font-medium">{user.display_name}</div>
                            {typingUsers[user.id] && (
                              <div className="text-xs text-muted-foreground flex items-center gap-1">
                                <div className="flex gap-0.5">
                                  <div className="w-1 h-1 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                                  <div className="w-1 h-1 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                                  <div className="w-1 h-1 bg-primary rounded-full animate-bounce"></div>
                                </div>
                                typing...
                              </div>
                            )}
                          </div>
                          {unreadCounts[`private_${user.id}`] > 0 && (
                            <Badge variant="destructive" className="text-xs min-w-[20px] h-5 rounded-full">
                              {unreadCounts[`private_${user.id}`]}
                            </Badge>
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleBlockUser(user.id)}
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                        >
                          <UserX className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* AI Chat section */}
                <div className="border-t border-border/50">
                  <div className="px-4 py-3">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                      AI Assistant
                    </h3>
                  </div>
                  <div className="px-4 pb-4">
                    <Button
                      variant={isAIChatActive ? "default" : "ghost"}
                      onClick={() => {
                        setIsAIChatActive(true)
                        setActiveGroup(null)
                        setActivePrivateChat(null)
                        setIsMobileMenuOpen(false)
                      }}
                      className="w-full justify-start gap-3 h-10 font-medium transition-all hover:scale-[1.01]"
                    >
                      <div className="w-6 h-6 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center">
                        <Bot className="w-4 h-4 text-white" />
                      </div>
                      <span>Chat with AI</span>
                      <div className="ml-auto w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    </Button>
                  </div>
                </div>
              </div>

              {/* Theme toggle */}
              <div className="p-4 border-t border-border/50">
                <Button variant="ghost" onClick={toggleTheme} className="w-full justify-start gap-3 h-10 font-medium">
                  {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Profile Modal */}
      {showProfile && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md animate-in zoom-in-95 duration-300">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">Profile Settings</h2>
                <Button variant="ghost" size="sm" onClick={() => setShowProfile(false)}>
                  <X className="w-5 h-5" />
                </Button>
              </div>

              <div className="space-y-6">
                {/* Profile Picture */}
                <div className="flex flex-col items-center gap-4">
                  <div className="relative">
                    <Avatar className="w-20 h-20">
                      <AvatarImage src={currentUser?.avatar_url || undefined} alt={currentUser?.display_name} />
                      <AvatarFallback className="text-2xl bg-primary/10 text-primary">
                        {currentUser?.display_name?.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="absolute -bottom-2 -right-2 h-8 w-8 rounded-full p-0"
                      onClick={() => document.getElementById("avatar-upload")?.click()}
                    >
                      <Camera className="w-4 h-4" />
                    </Button>
                    <input
                      id="avatar-upload"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                    />
                  </div>
                  {currentUser?.avatar_url && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={removeAvatar}
                      className="text-destructive hover:text-destructive bg-transparent"
                    >
                      Remove Photo
                    </Button>
                  )}
                </div>

                {/* Profile Form */}
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-foreground mb-2 block">Display Name</label>
                    <input
                      type="text"
                      value={profileForm.displayName}
                      onChange={(e) => setProfileForm((prev) => ({ ...prev, displayName: e.target.value }))}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50"
                      placeholder="Enter your display name"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-foreground mb-2 block">Bio</label>
                    <textarea
                      value={profileForm.bio}
                      onChange={(e) => setProfileForm((prev) => ({ ...prev, bio: e.target.value }))}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 resize-none"
                      placeholder="Tell us about yourself..."
                      rows={3}
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 pt-4">
                  <Button onClick={updateProfile} className="flex-1" disabled={!profileForm.displayName.trim()}>
                    Save Changes
                  </Button>
                  <Button
                    variant="outline"
                    onClick={logout}
                    className="text-destructive hover:text-destructive bg-transparent"
                  >
                    Logout
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateGroup && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md animate-in zoom-in-95 duration-300">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">Create New Group</h2>
                <Button variant="ghost" size="sm" onClick={() => setShowCreateGroup(false)}>
                  <X className="w-5 h-5" />
                </Button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-foreground mb-2 block">Group Name</label>
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50"
                    placeholder="Enter group name"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium text-foreground mb-2 block">Description</label>
                  <textarea
                    value={newGroupDescription}
                    onChange={(e) => setNewGroupDescription(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 resize-none"
                    placeholder="What's this group about?"
                    rows={3}
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <Button onClick={createGroup} className="flex-1" disabled={!newGroupName.trim()}>
                    Create Group
                  </Button>
                  <Button variant="outline" onClick={() => setShowCreateGroup(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Join Group Modal */}
      {showJoinGroup && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md animate-in zoom-in-95 duration-300">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">Join Group</h2>
                <Button variant="ghost" size="sm" onClick={() => setShowJoinGroup(false)}>
                  <X className="w-5 h-5" />
                </Button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-foreground mb-2 block">Invite Code</label>
                  <input
                    type="text"
                    value={joinGroupCode}
                    onChange={(e) => setJoinGroupCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 font-mono text-center text-lg tracking-wider"
                    placeholder="ABCDEF"
                    maxLength={6}
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <Button onClick={joinGroup} className="flex-1" disabled={joinGroupCode.length !== 6}>
                    Join Group
                  </Button>
                  <Button variant="outline" onClick={() => setShowJoinGroup(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {debugMode && (
        <div className="border-t border-border/50 bg-muted/30 p-4">
          <div className="text-xs space-y-2">
            <div className="font-semibold text-foreground">Real-time Debug Panel</div>
            <div className="grid grid-cols-2 gap-4 text-muted-foreground">
              <div>
                <div className="font-medium">Connection:</div>
                <div>{connectionStatus}</div>
                <div className="font-medium mt-2">Last Activity:</div>
                <div>{lastActivity}</div>
              </div>
              <div>
                <div className="font-medium">Online Users:</div>
                <div>{Array.from(onlineUsers).length} online</div>
                <div className="font-medium mt-2">Typing:</div>
                <div>{Array.from(typingUsers).length} typing</div>
              </div>
            </div>
            <div className="pt-2 border-t border-border/50">
              <div className="font-medium">Channels Status:</div>
              <div className="text-xs space-y-1">
                <div>Messages: {messagesChannel?.state || "Not connected"}</div>
                <div>Groups: {groupsChannel?.state || "Not connected"}</div>
                <div>Presence: {presenceChannel?.state || "Not connected"}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
