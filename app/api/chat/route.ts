import { streamText } from "ai"
import { openai } from "@ai-sdk/openai"
import { createClient } from "@/lib/supabase/server"

export async function POST(req: Request) {
  try {
    const { messages, userId, chatId, chatType } = await req.json()

    if (!userId) {
      return new Response("Unauthorized", { status: 401 })
    }

    // Verify user authentication with Supabase
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user || user.id !== userId) {
      return new Response("Unauthorized", { status: 401 })
    }

    // Get user profile for context
    const { data: profile } = await supabase.from("profiles").select("display_name, username").eq("id", userId).single()

    const systemPrompt = `You are a helpful AI assistant in a chat application called ChatConnect. 
    You're chatting with ${profile?.display_name || "a user"} (@${profile?.username || "user"}).
    Be conversational, helpful, and engaging. Keep responses concise but informative.
    You can help with questions, provide advice, have casual conversations, or assist with various tasks.`

    const result = await streamText({
      model: openai("gpt-4o-mini"),
      system: systemPrompt,
      messages: messages.map((msg: any) => ({
        role: msg.role,
        content: msg.content,
      })),
      maxTokens: 500,
      temperature: 0.7,
    })

    // Store the AI response in the database
    const aiResponseContent = await result.text

    const messageData = {
      content: aiResponseContent,
      user_id: "ai-assistant", // Special AI user ID
      message_type: "ai" as const,
      ...(chatType === "group" ? { group_id: chatId } : { recipient_id: userId }),
    }

    await supabase.from("messages").insert([messageData])

    return result.toDataStreamResponse()
  } catch (error) {
    console.error("AI Chat Error:", error)
    return new Response("Internal Server Error", { status: 500 })
  }
}
