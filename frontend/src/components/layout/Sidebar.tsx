'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Network,
  Users,
  ArrowRightLeft,
  AlertTriangle,
  Shield,
  Brain,
  HelpCircle,
} from 'lucide-react';

const navItems = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/network', label: 'Network Graph', icon: Network },
  { href: '/analytics', label: 'Graph Analytics', icon: Brain },
  { href: '/accounts', label: 'Accounts', icon: Users },
  { href: '/transactions', label: 'Transactions', icon: ArrowRightLeft },
  { href: '/alerts', label: 'Alerts', icon: AlertTriangle },
  { href: '/help', label: 'Help & FAQ', icon: HelpCircle },
];

const DEFAULT_WIDTH = 256; // 16rem = w-64
const MIN_WIDTH = 64;  // Collapsed — icons only
const MAX_WIDTH = 700;

export default function Sidebar() {
  const pathname = usePathname();
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [isDragging, setIsDragging] = useState(false);
  const [apiStatus, setApiStatus] = useState<'connected' | 'disconnected' | 'checking'>('checking');
  const sidebarRef = useRef<HTMLElement>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return;
    const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, e.clientX));
    setWidth(newWidth);
  }, [isDragging]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  // Update main content margin via CSS variable
  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-width', `${width}px`);
  }, [width]);

  // Health check polling every 15 seconds
  useEffect(() => {
    const checkHealth = async () => {
      try {
        const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';
        const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(5000) });
        setApiStatus(res.ok ? 'connected' : 'disconnected');
      } catch {
        setApiStatus('disconnected');
      }
    };
    checkHealth();
    const interval = setInterval(checkHealth, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <aside
      ref={sidebarRef}
      className="fixed left-0 top-0 h-screen bg-[#1a1d27] border-r border-[#2a2d3a] flex flex-col z-50"
      style={{ width: `${width}px` }}
    >
      {/* Logo */}
      <div className={cn("border-b border-[#2a2d3a]", width < 140 ? "p-3 flex justify-center" : "p-6")}>
        <div className={cn("flex items-center gap-4", width < 140 && "justify-center")}>
          <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5 text-white" />
          </div>
          {width >= 140 && (
            <div className="overflow-hidden">
              <h1 className="text-lg font-bold text-white tracking-tight truncate">FraudNet</h1>
            </div>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className={cn("flex-1 space-y-1 overflow-y-auto", width < 140 ? "p-2" : "p-4")}>
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={width < 140 ? item.label : undefined}
              className={cn(
                'flex items-center rounded-lg text-sm font-medium transition-colors border',
                width < 140 ? 'justify-center p-2.5' : 'gap-3 px-4 py-2.5',
                isActive
                  ? 'bg-indigo-600/20 text-indigo-400 border-indigo-500/30'
                  : 'text-gray-400 hover:text-white hover:bg-white/5 border-transparent'
              )}
            >
              <item.icon className="w-4.5 h-4.5 shrink-0" />
              {width >= 140 && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-[#2a2d3a] p-4">
        <div className={cn("flex items-center gap-2", width < 140 ? "justify-center" : "px-4 py-2")}>
          <div className={cn(
            "w-2 h-2 rounded-full",
            apiStatus === 'connected' && "bg-green-400 pulse-dot",
            apiStatus === 'disconnected' && "bg-red-400",
            apiStatus === 'checking' && "bg-yellow-400 animate-pulse"
          )} title={apiStatus === 'connected' ? 'All systems operational' : apiStatus === 'disconnected' ? 'Backend service is currently unreachable' : 'Checking system status...'} />
          {width >= 140 && (
            <span className={cn("text-xs truncate", 
              apiStatus === 'connected' ? "text-gray-500" : apiStatus === 'disconnected' ? "text-red-400" : "text-yellow-400"
            )}>
              {apiStatus === 'connected' ? 'System Active' : apiStatus === 'disconnected' ? 'Service Unavailable' : 'Connecting...'}
            </span>
          )}
        </div>
      </div>

      {/* Resize Handle */}
      <div
        onMouseDown={handleMouseDown}
        className={cn(
          'absolute top-0 right-0 w-1 h-full cursor-col-resize group hover:bg-indigo-500/50 transition-colors',
          isDragging && 'bg-indigo-500'
        )}
      >
        {/* Visual grip indicator */}
        <div className="absolute top-1/2 -translate-y-1/2 right-0 w-1 h-8 rounded-full bg-gray-600 group-hover:bg-indigo-400 transition-colors" />
      </div>
    </aside>
  );
}
