"use client"

import type React from "react"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import { MessageSquare, Sun, Moon, X, Plus, Users, Settings, LogOut, Bot, Wifi, WifiOff } from "lucide-react"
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
  const [activeGroup, setActiveGroup] = useState<string | null>(null)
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
    api: '/api/chat',
    body: {
      userId: currentUser?.id,
      chatId: activePrivateChat || activeGroup,
      chatType: activeGroup ? 'group' : 'private'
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
    }
  })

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

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  const broadcastTyping = (typing: boolean) => {
    if (!presenceChannel || !currentUser) return
    
    const channelId = activeGroup || activePrivateChat
    if (!channelId) return

    presenceChannel.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        user_id: currentUser.id,
        user_name: currentUser.display_name,
        typing,
        channel_id: channelId
      }
    })
  }

  const updateUnreadCount = (chatId: string, increment = true) => {
    setUnreadCounts(prev => ({
      ...prev,
      [chatId]: increment ? (prev[chatId] || 0) + 1 : 0
    }))
  }

  const markAsRead = (chatId: string) => {
    setUnreadCounts(prev => ({
      ...prev,
      [chatId]: 0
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
              if (chatId !== activeGroup && chatId !== activePrivateChat && newMessage.user_id !== currentUser.id) {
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
        setIsConnected(status === 'SUBSCRIBED')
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
      .channel('presence')
      .on('presence', { event: 'sync' }, () => {
        const state = presChannel.presenceState()
        const online = new Set<string>()
        Object.values(state).forEach((presences: any) => {
          presences.forEach((presence: any) => {
            online.add(presence.user_id)
          })
        })
        setOnlineUsers(online)
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.user_id !== currentUser.id) {
          setTypingUsers(prev => {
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
            setTypingUsers(prev => {
              const updated = new Set(prev)
              updated.delete(payload.user_id)
              return updated
            })
          }, 5000)
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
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
        query = query.eq("group_id", activeGroup)
        markAsRead(activeGroup)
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
        message_type: isAIChatActive ? 'ai' : 'text',
        ...(activeGroup ? { group_id: activeGroup } : { recipient_id: activePrivateChat }),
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
          role: 'user' as const,
          content: messageData.content,
        }
        
        setAiChatMessages(prev => [...prev, userMessage])
        
        // Trigger AI response via useChat hook
        handleAiSubmit(new Event('submit') as any, {
          data: { content: messageData.content }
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
          id: 'welcome',
          role: 'assistant',
          content: `Hello ${currentUser?.display_name}! I'm your AI assistant. How can I help you today?`,
        }
      ])
    }
  }


  const createGroup = async () => {
    if (!currentUser) return

    const groupName = prompt("Enter group name:")
    if (!groupName?.trim()) return

    try {
      const groupData = {
        name: groupName.trim(),
        description: "A new chat group",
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

      setActiveGroup(newGroup.id)
      setActivePrivateChat(null)

      toast({
        title: "Group Created!",
        description: `${groupName} has been created. Share the invite code: ${newGroup.invite_code}`,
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
    if (!currentUser || !joinCode.trim()) return

    try {
      const { data: group, error: groupError } = await supabase
        .from("chat_groups")
        .select("*")
        .eq("invite_code", joinCode.trim().toUpperCase())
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
        setActiveGroup(group.id)
        setActivePrivateChat(null)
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

      setActiveGroup(group.id)
      setActivePrivateChat(null)
      setJoinCode("")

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

  const updateProfile = () => {
  }

  const handleAvatarUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
  }

  const removeAvatar = () => {
  }

  const applyTheme = (newTheme: "light" | "dark") => {
    document.documentElement.className = newTheme
  }

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light"
    setTheme(newTheme)
    applyTheme(newTheme)
    localStorage.setItem("realtime_chat_db_theme", newTheme)
  }

  const activeGroupData = chatGroups.find((g) => g.id === activeGroup)
  const groupMessages = messages.filter((m) => m.group_id === activeGroup)
  const userGroups = chatGroups.filter((g) => currentUser && g.created_by === currentUser.id)

  const displayMessages = isAIChatActive 
    ? aiChatMessages.map(msg => ({
        id: msg.id,
        content: msg.content,
        user_id: msg.role === 'user' ? currentUser?.id : 'ai-assistant',
        message_type: 'ai' as const,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }))
    : activeGroup 
      ? messages.filter(m => m.group_id === activeGroup)
      : activePrivateChat
        ? messages.filter(m => 
            (m.user_id === currentUser?.id && m.recipient_id === activePrivateChat) ||
            (m.user_id === activePrivateChat && m.recipient_id === currentUser?.id)
          ).filter(m => !blockedUsers.some(bu => bu.blocked_id === m.user_id))
        : []

  const availableUsers = allUsers.filter((user) => user.id !== currentUser?.id && !blockedUsers.some((bu) => bu.blocked_id === user.id))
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


  return (
    <div className={`min-h-screen bg-background text-foreground ${theme}`}>
      <div className="flex h-screen">
        {/* Mobile sidebar overlay */}
        {isMobileSidebarOpen && (
          <div 
            className="fixed inset-0 bg-black/50 z-40 lg:hidden" 
            onClick={() => setIsMobileSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <div className={`
          ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
          fixed lg:static inset-y-0 left-0 z-50 w-80 bg-card border-r border-border/50 
          transition-transform duration-300 ease-in-out flex flex-col
        `}>
          {/* Sidebar Header */}
          <div className="p-4 border-b border-border/50 bg-card/80 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-10 h-10 bg-gradient-to-br from-primary to-primary/80 rounded-xl flex items-center justify-center shadow-lg">
                    <MessageSquare className="w-5 h-5 text-primary-foreground" />
                  </div>
                  {/* Added connection status indicator */}
                  <div className={`absolute -top-1 -right-1 w-3 h-3 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'} ${isConnected ? 'animate-pulse' : ''}`}></div>
                </div>
                <div>
                  <h1 className="text-lg font-bold bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
                    ChatConnect
                  </h1>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                    {isConnected ? 'Connected' : 'Disconnected'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={toggleTheme}
                  className="w-8 h-8 p-0 hover:bg-accent/50"
                >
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
                  <AvatarImage src={currentUser.avatar_url || "/placeholder.svg"} />
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                    {currentUser.display_name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {/* Added online status indicator */}
                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-background"></div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{currentUser.display_name}</p>
                <p className="text-xs text-muted-foreground truncate">@{currentUser.username}</p>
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
              <Button onClick={createGroup} variant="outline" className="flex-1 gap-2 h-10 bg-transparent">
                <Plus className="w-4 h-4" />
                Create
              </Button>
              <div className="flex gap-1 flex-1">
                <Input
                  placeholder="Enter code"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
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
                  variant={activeGroup === group.id ? "default" : "ghost"}
                  onClick={() => {
                    setActiveGroup(group.id)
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
                        <AvatarImage \
