import React from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import ClassroomIntro from "@/pages/ClassroomIntro";
import BookApp from "@/pages/book/BookApp";

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-amber-50 px-6">
          <div className="max-w-xl rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
            <h1 className="text-lg font-bold text-amber-900">页面渲染出错</h1>
            <p className="mt-3 text-sm text-amber-700 whitespace-pre-wrap">{this.state.error.message}</p>
            <button
              onClick={() => {
                this.setState({ error: null });
                window.location.href = "/book";
              }}
              className="mt-5 rounded-xl bg-amber-800 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700"
            >
              返回书本页面
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <Router>
        <Routes>
          {/* 初始视频引入页 */}
          <Route path="/" element={<ClassroomIntro />} />
          {/* 书本式主应用：引导、主页、选择、地图、对话全部在书页内完成 */}
          <Route path="/book" element={<BookApp />} />
        </Routes>
      </Router>
    </AppErrorBoundary>
  );
}
