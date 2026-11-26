import { Lock, ShieldCheck, Users } from 'lucide-react';
import React from 'react';
import type { AppRoute, Category } from '../types.ts';

interface AboutViewProps {
  categories: Category[];
  onNavigate: (route: AppRoute) => void;
}

export function CategoriesView({ categories, onNavigate }: AboutViewProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 pb-20">
      <div className="max-w-2xl mb-8">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E36] dark:text-white mb-2">
          Marketplace Categories
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Explore second-hand textbooks, electronics, hostel gear, and sports equipment across all UIT RGPV departments.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onNavigate({ name: 'browse', category: cat.slug })}
            className="p-5 text-left bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] hover:border-emerald-600 rounded-xl transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F1E36] dark:text-white mb-1">
                {cat.name}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {cat.description || 'Browse verified student listings in this category.'}
              </p>
            </div>
            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
              {cat.activeCount ?? 0} active listings
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function AboutView({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 pb-20 space-y-8">
      <div className="p-8 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-2">
          Community Platform Notice
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E36] dark:text-white mb-4">
          About UIT CampusMart
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
          UIT CampusMart is a dedicated student-to-student marketplace built specifically for students of the University Institute of Technology, Rajiv Gandhi Proudyogiki Vishwavidyalaya (UIT RGPV), Bhopal, Madhya Pradesh.
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          This is an independent student community marketplace platform and does not claim official university administration endorsement. Access is gated through an administrator-verified student enrollment registry to keep exchanges trustworthy and campus-exclusive.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
          <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 mb-3" />
          <h2 className="font-display text-base font-semibold text-[#0F1E36] dark:text-white mb-1.5">
            Enrollment Registry Check
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Every student account claims an active official RGPV enrollment record (stored safely as a string to preserve leading zeros) and completes OTP or administrator verification.
          </p>
        </div>

        <div className="p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
          <Lock className="w-5 h-5 text-emerald-700 dark:text-emerald-400 mb-3" />
          <h2 className="font-display text-base font-semibold text-[#0F1E36] dark:text-white mb-1.5">
            Privacy Protection
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Enrollment numbers, personal emails, and phone numbers are never exposed publicly on product pages unless you explicitly opt into sharing phone contact.
          </p>
        </div>

        <div className="p-6 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
          <Users className="w-5 h-5 text-emerald-700 dark:text-emerald-400 mb-3" />
          <h2 className="font-display text-base font-semibold text-[#0F1E36] dark:text-white mb-1.5">
            Buy, Exchange & Donate
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Pass forward semester notes for free, swap engineering drawing equipment, or sell bicycles and laptops directly to fellow UIT students.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'browse' })}
          className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded-lg"
        >
          Browse Marketplace
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'auth', mode: 'register' })}
          className="px-5 py-2.5 bg-white dark:bg-[#111C2F] border border-slate-300 dark:border-[#243652] text-sm font-medium rounded-lg"
        >
          Student Registration
        </button>
      </div>
    </div>
  );
}
