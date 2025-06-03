import React, { useState, useEffect } from 'react';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import "./css/profile-menu.css";
import BootstrapDialog from './BootstrapDialog';
import MenuItemButton from './MenuItemButton';
import { menuItems } from './menuItems';
import { CurrentDeviceDrawer } from './DevicesMenu';

export default function ProfileMenu({ title, openUserMenu, setOpenUserMenu, socket, KEYS }) {
    const [selectedMenu, setSelectedMenu] = useState(null);
    const [openCurrDeviceDrawer, setOpenCurrDeviceDrawer] = useState(false);
    const [currDeviceHash, setCurrDeviceHash] = useState(undefined);
    const [currDeviceData, setCurrDeviceData] = useState(undefined);
    const [devices, setDevices] = useState([]);

    const theme = useTheme();
    const isSmallScreen = useMediaQuery(theme.breakpoints.down('sm'));

    useEffect(() => {
        if (!openUserMenu) {
            setSelectedMenu(null);
        }
    }, [openUserMenu]);

    const handleBack = () => setSelectedMenu(null);

    return (
        <>
            <BootstrapDialog
                onClose={() => setOpenUserMenu(false)}
                aria-labelledby="ProfileMenuTitle"
                open={openUserMenu}
                id="ProfileMenuModal"
                PaperProps={{
                    style: {
                        width: isSmallScreen ? '90vw' : '25vw',
                        maxWidth: '90vw',
                    },
                }}

            >
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '16px',
                        position: 'relative',
                        fontSize: isSmallScreen ? 18 : 25,
                        fontWeight: 'bold',
                        fontFamily: 'Tahoma, serif',
                        zIndex: 20,       // выше остальных
                        backgroundColor: 'white',  // чтобы не было прозрачности
                    }}
                    id="ProfileMenuTitle"
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        {selectedMenu && (
                            <IconButton aria-label="back" onClick={handleBack} sx={{ color: 'inherit' }} size={isSmallScreen ? 'small' : 'medium'}>
                                ←
                            </IconButton>
                        )}
                        <span>{selectedMenu ? selectedMenu.title : title}</span>
                    </div>

                    <IconButton
                        aria-label="close"
                        onClick={() => setOpenUserMenu(false)}
                        sx={(theme) => ({
                            position: 'absolute',
                            right: 8,
                            top: 8,
                            color: theme.palette.grey[500],
                            zIndex: 30,    // обязательно выше всего
                            backgroundColor: 'transparent',
                        })}
                        size={isSmallScreen ? 'small' : 'medium'}
                    >
                        <CloseIcon />
                    </IconButton>
                </div>

                <div
                    style={{
                        display: 'flex',
                        flexDirection: isSmallScreen ? 'column' : 'row',
                        gap: '1.5rem',
                        flexWrap: 'wrap',
                        justifyContent: isSmallScreen ? 'flex-start' : 'center',
                        padding: '16px',
                        minHeight: 200,
                    }}
                >

                {selectedMenu ? (
                        selectedMenu.component({
                            socket,
                            KEYS,
                            setOpenUserMenu,
                            selectedMenu,
                            setSelectedMenu,
                            setOpenCurrDeviceDrawer,
                            setCurrDeviceData,
                            setCurrDeviceHash,
                            devices,
                            setDevices,
                        })
                    ) : (
                        menuItems.map((menuItem, idx) => (
                            <MenuItemButton
                                key={idx}
                                menuItem={menuItem}
                                onClick={(event) => {
                                    if (menuItem.component) {
                                        setSelectedMenu(menuItem);
                                    } else {
                                        menuItem.handler(event, setOpenUserMenu, openUserMenu, socket);
                                    }
                                }}
                            />
                        ))
                    )}
                </div>
            </BootstrapDialog>

            <CurrentDeviceDrawer
                openCurrDeviceDrawer={openCurrDeviceDrawer}
                setOpenCurrDeviceDrawer={setOpenCurrDeviceDrawer}
                selectedMenu={selectedMenu}
                setOpenUserMenu={setOpenUserMenu}
                setSelectedMenu={setSelectedMenu}
                currDeviceData={currDeviceData}
                socket={socket}
                currDeviceHash={currDeviceHash}
                devices={devices}
                setDevices={setDevices}
            />
        </>
    );
}
