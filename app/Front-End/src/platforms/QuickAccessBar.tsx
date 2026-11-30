// Quick-access brand bar driven by Shared/platforms and Front-End/src/platforms/registry.ts.
import React from 'react'
import './QuickAccessBar.css'
import { QUICK_ACCESS_PLATFORMS } from './registry'

interface QuickAccessBarProps {
  onOpenExternal: (url: string) => void
}

export const QuickAccessBar: React.FC<QuickAccessBarProps> = ({ onOpenExternal }) => {
  return (
    <div className="quick-access-bar-minimal">
      <div className="quick-access-buttons">
        {QUICK_ACCESS_PLATFORMS.map(({ id, name, homeUrl, buttonClass, iconSize, Icon }) => (
          <button
            key={id}
            className={`brand-icon-btn ${buttonClass}`}
            onClick={() => onOpenExternal(homeUrl)}
            title={name}
            aria-label={name}
          >
            <Icon size={iconSize ?? 20} />
          </button>
        ))}
      </div>
    </div>
  )
}

export default QuickAccessBar
