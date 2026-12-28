import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, ShieldCheck, Sparkles, Truck, Zap } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-ink-200 bg-ink-950 text-ink-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {/* Trust strip */}
        <div className="mb-10 grid gap-6 border-b border-white/10 pb-10 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Sparkles, title: 'Smart Fit Scores', desc: 'Transparent 0–100 scoring grounded in real specs.' },
            { icon: ShieldCheck, title: 'Verified Compatibility', desc: 'Port, PD wattage & USB budget checked automatically.' },
            { icon: Zap, title: 'Live Verified Pricing', desc: 'Real-time stock, MRP, discounts, and order totals.' },
            { icon: Truck, title: 'Fast Free Shipping', desc: 'Free delivery across India on orders above ₹999.' },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-cyan-400">
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-white">{item.title}</h4>
                <p className="mt-0.5 text-xs text-ink-400">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-cyan-400 text-white">
                <Compass className="h-5 w-5" />
              </div>
              <span className="font-display text-lg font-extrabold text-white">
                CartPilot <span className="text-cyan-400">AI</span>
              </span>
            </div>
            <p className="mt-3 max-w-md text-sm text-ink-400">
              Shop by Goal, Not by Keywords. CartPilot AI transforms online shopping from manual product filtering into intelligent, budget-respecting, compatibility-checked baskets.
            </p>
            <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-brand-400">
              Your Goal. Your Budget. Your Perfect Basket.
            </p>
          </div>

          <div>
            <h5 className="text-xs font-bold uppercase tracking-wider text-white">Explore</h5>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/mission" className="hover:text-white">AI Mission Mode</Link></li>
              <li><Link to="/products" className="hover:text-white">Product Catalogue</Link></li>
              <li><Link to="/visual-search" className="hover:text-white">Visual Image Search</Link></li>
              <li><Link to="/compare" className="hover:text-white">Product Comparison</Link></li>
              <li><Link to="/missions" className="hover:text-white">Saved Missions</Link></li>
            </ul>
          </div>

          <div>
            <h5 className="text-xs font-bold uppercase tracking-wider text-white">Account</h5>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/account" className="hover:text-white">My Account</Link></li>
              <li><Link to="/orders" className="hover:text-white">Track Orders</Link></li>
              <li><Link to="/cart" className="hover:text-white">Shopping Cart</Link></li>
              <li><Link to="/auth" className="hover:text-white">Sign In / Register</Link></li>
              <li><Link to="/admin" className="hover:text-white">Admin Console</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-xs text-ink-500 sm:flex-row">
          <span>© {new Date().getFullYear()} CartPilot AI. All rights reserved.</span>
          <span>Shop by Goal, Not by Keywords.</span>
        </div>
      </div>
    </footer>
  );
}
