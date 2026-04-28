import React, { useState, useEffect } from 'react'
import { Bot, X, Send, MessageCircle } from 'lucide-react'

interface Message {
  id: string
  text: string
  isBot: boolean
  timestamp: Date
}

const SYSTEM_INTRO = "你好！我是你的智能助手，专门帮助你更快地操作这个长安诗词系统。我可以为你介绍系统功能、解答使用问题，让你更好地体验诗词之美。有什么可以帮助你的吗？"

const SYSTEM_HELP = [
  "🏠 **首页导航**：快速访问各个功能模块",
  "📚 **诗词选择**：选择你喜欢的诗人进行对话",
  "🗺️ **足迹地图**：查看诗人的生平足迹",
  "🏆 **成就墙**：解锁诗人的个人空间",
  "💬 **智能对话**：与诗人进行诗词交流",
  "🎯 **个性化推荐**：根据你的兴趣推荐内容"
]

export default function RobotAssistant() {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [inputText, setInputText] = useState('')
  const [hasShownIntro, setHasShownIntro] = useState(false)
  const [isTyping, setIsTyping] = useState(false)

  // 检查是否首次进入
  useEffect(() => {
    const introShown = localStorage.getItem('robot_intro_shown')
    if (!introShown) {
      setTimeout(() => {
        showIntro()
        localStorage.setItem('robot_intro_shown', '1')
      }, 2000)
    }
  }, [])

  const showIntro = () => {
    const introMessage: Message = {
      id: 'intro',
      text: SYSTEM_INTRO,
      isBot: true,
      timestamp: new Date()
    }
    setMessages([introMessage])
    setIsOpen(true)
    setHasShownIntro(true)
  }

  const generateResponse = (userInput: string): string => {
    const input = userInput.toLowerCase()
    
    // 功能介绍相关
    if (input.includes('功能') || input.includes('介绍') || input.includes('能做什么')) {
      return `这个长安诗词系统有以下主要功能：\n\n${SYSTEM_HELP.join('\n')}\n\n你想了解哪个功能的详细使用方法吗？`
    }
    
    // 导航相关
    if (input.includes('首页') || input.includes('导航') || input.includes('怎么用')) {
      return "在首页你可以快速访问所有功能模块。点击不同的卡片即可进入对应功能：诗词对话、足迹地图、成就墙等。每个功能都有详细的引导，不用担心不会使用！"
    }
    
    // 诗人对话相关
    if (input.includes('对话') || input.includes('聊天') || input.includes('诗人')) {
      return "你可以选择喜欢的诗人进行对话，比如李白、杜甫、白居易等。每个诗人都有独特的性格和风格，你可以和他们讨论诗词、了解生平，或者只是闲聊。对话会记录在你的足迹中哦！"
    }
    
    // 地图相关
    if (input.includes('地图') || input.includes('足迹') || input.includes('生平')) {
      return "足迹地图展示了诗人的生平轨迹，你可以看到他们去过的地方、创作的重要诗作。点击地图上的标记可以查看详细信息，了解诗人的游历经历和创作背景。"
    }
    
    // 成就相关
    if (input.includes('成就') || input.includes('解锁') || input.includes('个人空间')) {
      return "通过使用系统功能，你可以逐步解锁诗人的成就。每个诗人都有独特的个人空间，包含他们的生平介绍、代表作品、性格特点等。收集所有诗人的成就，成为诗词达人！"
    }
    
    // 默认回复
    return "我理解你的问题。这个系统是一个诗词学习和交流平台，你可以在这里与古代诗人对话、查看足迹地图、解锁成就等。如果需要具体帮助，可以告诉我你想了解哪个功能，我会为你详细解答！"
  }

  const sendMessage = () => {
    if (!inputText.trim()) return

    const userMessage: Message = {
      id: Date.now().toString(),
      text: inputText,
      isBot: false,
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInputText('')
    setIsTyping(true)

    // 模拟机器人回复
    setTimeout(() => {
      const botMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: generateResponse(inputText),
        isBot: true,
        timestamp: new Date()
      }
      setMessages(prev => [...prev, botMessage])
      setIsTyping(false)
    }, 1000)
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  if (!isOpen) {
    return (
      <div className="fixed bottom-6 right-6 z-50">
        <button
          onClick={() => setIsOpen(true)}
          className="bg-gradient-to-r from-blue-500 to-purple-600 text-white p-6 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-110 group"
          title="智能助手"
        >
          <Bot className="w-8 h-8 group-hover:animate-bounce" />
          {!hasShownIntro && (
            <div className="absolute -top-2 -right-2 w-3 h-3 bg-red-500 rounded-full animate-pulse" />
          )}
        </button>
      </div>
    )
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 w-80 h-96 rounded-lg shadow-2xl flex flex-col border border-white/10 bg-white/5 backdrop-blur-md">
      {/* 头部 */}
      <div className="bg-white/10 text-white p-4 rounded-t-lg flex items-center justify-between border-b border-white/10">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-full bg-indigo-500 flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
          <span className="font-medium text-lg">ai唐诗学习助手</span>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="hover:bg-white/20 p-1 rounded transition-colors"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* 消息区域 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.isBot ? 'justify-start' : 'justify-end'}`}
          >
            {message.isBot && <div className="w-8 h-8 rounded-full bg-indigo-500 shrink-0 mr-2" />}
            <div
              className={`max-w-[80%] p-3 rounded-2xl text-lg leading-relaxed ${
                message.isBot
                  ? 'bg-slate-700/80 text-white rounded-tl-none'
                  : 'bg-sky-500 text-white rounded-tr-none'
              }`}
            >
              <p className="whitespace-pre-wrap">{message.text}</p>
            </div>
          </div>
        ))}
        {isTyping && (
          <div className="flex justify-start">
            <div className="w-8 h-8 rounded-full bg-indigo-500 shrink-0 mr-2" />
            <div className="bg-slate-700/80 text-white p-3 rounded-2xl rounded-tl-none">
              <div className="flex space-x-1">
                <div className="w-2 h-2 bg-white/60 rounded-full animate-bounce" />
                <div className="w-2 h-2 bg-white/60 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
                <div className="w-2 h-2 bg-white/60 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 输入区域 */}
      <div className="p-4 border-t border-white/10">
        <div className="flex space-x-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="问一些关于唐诗的事..."
            className="flex-1 px-4 py-3 bg-white/10 border border-white/20 rounded-full focus:outline-none focus:ring-2 focus:ring-sky-400 text-lg text-white placeholder:text-white/50"
          />
          <button
            onClick={sendMessage}
            disabled={!inputText.trim()}
            className="bg-sky-500 text-white p-3 rounded-full hover:bg-sky-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  )
}
