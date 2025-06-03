import React from 'react';

export default function MenuItemButton({menuItem, onClick}) {
    return (
        <button
            style={{
                background: "none",
                border: "none",
                fontSize: 25,
                cursor: "pointer",
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                minWidth: 80,
                padding: '12px 8px',
                userSelect: 'none',
                position: 'relative',
                zIndex: 10,
            }}
            onClick={onClick}
            aria-label={menuItem.title}
        >
            {menuItem.icon}
            <span>{menuItem.title}</span>
        </button>

    );
}
