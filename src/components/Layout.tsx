import React from 'react';
import { Home, BookOpen, Settings, Search, ChevronDown, User, Plus, Beaker, Map, Video } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();

  const navItems = [
    { icon: Home, label: '首页', path: '/poetry-hub' },
    { icon: Map, label: '诗歌', path: '/poetry/poet-life/select' },
    { icon: BookOpen, label: '李白', path: '/poetry/poet-life/libai' },
  ];

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-20 lg:w-24 bg-[#2F3A4A] flex flex-col items-center py-6 space-y-8 z-20 shrink-0">
        <div className="flex flex-col items-center space-y-1 mb-4">
          <div className="w-12 h-12 rounded-full bg-gray-400 flex items-center justify-center text-white mb-1">
            <User size={24} />
          </div>
          <span className="text-white text-xs opacity-80">登录</span>
        </div>

        <nav className="flex-1 w-full flex flex-col items-center space-y-4">
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex flex-col items-center w-full py-3 transition-colors relative group",
                location.pathname === item.path 
                  ? "bg-[#3A7BFF] text-white" 
                  : "text-white/70 hover:text-white"
              )}
            >
              {location.pathname === item.path && (
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#3A7BFF]" />
              )}
              <item.icon size={24} className="mb-1" />
              <span className="text-[10px] lg:text-xs font-medium">{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-auto">
          <Link
            to="/settings"
            className="flex flex-col items-center text-white/70 hover:text-white py-3"
          >
            <Settings size={24} className="mb-1" />
            <span className="text-[10px] lg:text-xs font-medium">设置</span>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* TopNav */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center px-6 justify-between shrink-0 z-10">
          <div className="flex items-center space-y-0 space-x-6">
            <div className="flex items-center text-gray-700 cursor-pointer group">
              <span className="font-medium mr-1">全部课程</span>
              <ChevronDown size={16} className="text-gray-400 group-hover:text-gray-600" />
            </div>
          </div>

          <div className="flex-1 max-w-2xl px-8">
            <div className="relative">
              <input
                type="text"
                placeholder="找资料"
                className="w-full bg-gray-100 border-none rounded-full py-2 pl-10 pr-4 text-sm focus:ring-2 focus:ring-[#3A7BFF] outline-none transition-all"
              />
              <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <Link
              to="/poetry"
              className="text-sm font-semibold text-gray-600 hover:text-gray-900 px-3 py-2 rounded-full hover:bg-gray-100 transition-colors"
            >
              诗歌环游
            </Link>
            <Link 
              to="/upload"
              className="bg-[#3A7BFF] hover:bg-[#2F6CE5] text-white px-4 py-2 rounded-full flex items-center text-sm font-medium transition-colors shadow-sm"
            >
              <Plus size={18} className="mr-1" />
              <span>投稿</span>
            </Link>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto scroll-smooth relative">
          <img
            src="/backgrounds/book-bg.jpg"
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            draggable={false}
          />
          <div className="relative z-10 p-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
