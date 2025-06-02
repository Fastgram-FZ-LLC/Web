import { useState, useEffect } from 'react'; // не забудь импортировать useState
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import { styled } from '@mui/material/styles';
import "./css/profile-menu.css";
import LogoutIcon from '@mui/icons-material/Logout';
import Swal from 'sweetalert2';
import DevicesIcon from '@mui/icons-material/Devices';
import DevicesMenu from "./DevicesMenu";

const menuItems = [
    {
        title: "Devices",
        icon: <DevicesIcon fontSize="large" />,
        component: ({ socket, KEYS, setOpenUserMenu, selectedMenu, setSelectedMenu }) => <DevicesMenu socket={socket} KEYS={KEYS} setOpenUserMenu={setOpenUserMenu} selectedMenu={selectedMenu} setSelectedMenu={setSelectedMenu} />
    },
    {
        title: "Log out",
        icon: <LogoutIcon fontSize="large" />,
        handler: (event, setOpenUserMenu, openUserMenu, socket) => {
            setOpenUserMenu(false);
            Swal.fire({
                title: 'Are you sure you want to log out of your account?',
                text: 'You will have to go through the entire authorization process again if you log out now.',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Log out',
                cancelButtonText: 'Cancel'
            }).then((result) => {
                if (result.isConfirmed) {
                    localStorage.clear();
                    window.location.reload();
                } else {
                    setOpenUserMenu(true);
                }
            });
        }
    }
];


const BootstrapDialog = styled(Dialog)(({ theme }) => ({
    '& .MuiDialogContent-root': {
        padding: theme.spacing(2),
    },
    '& .MuiDialogActions-root': {
        padding: theme.spacing(1),
    },
    '& .MuiDialog-paper': {
        width: '25vw',
    },
}));



export default function ProfileMenu ({title, openUserMenu, setOpenUserMenu, socket, KEYS}) {
    const [selectedMenu, setSelectedMenu] = useState(null); // <--- состояние выбранного меню

    useEffect(() => {
        if (!openUserMenu) {
            setSelectedMenu(null);
        }
    }, [openUserMenu]);

    const handleBack = () => {
        setSelectedMenu(null);
    };

    return (
        <BootstrapDialog
            onClose={() => setOpenUserMenu(false)}
            aria-labelledby="ProfileMenuTitle"
            open={openUserMenu}
            id="ProfileMenuModal"
        >
            <DialogTitle
                sx={{
                    m: 0,
                    p: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}
                id="ProfileMenuTitle"
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexDirection: 'row' }}>
                    {selectedMenu && (
                        <IconButton
                            aria-label="back"
                            onClick={handleBack}
                            sx={{ color: 'inherit' }}
                        >
                            ←
                        </IconButton>
                    )}
                    <span>{selectedMenu ? selectedMenu.title : title}</span>
                </div>


            </DialogTitle>

            <IconButton
                aria-label="close"
                onClick={() => setOpenUserMenu(false)}
                sx={(theme) => ({
                    position: 'absolute',
                    right: 8,
                    top: 8,
                    color: theme.palette.grey[500],
                })}
            >
                <CloseIcon />
            </IconButton>
            <DialogContent dividers style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                {selectedMenu ? (
                    <>
                        {selectedMenu.component({ socket, KEYS, setOpenUserMenu, selectedMenu, setSelectedMenu })}
                    </>
                ) : (
                    menuItems.map((menuItem, idx) => (
                        <button key={idx} style={{
                            background: "none",
                            border: "none",
                            fontSize: 25,
                            cursor: "pointer",
                        }} onClick={(event) => {
                            if (menuItem.component) {
                                setSelectedMenu(menuItem); // сохраняем выбранный пункт
                            } else {
                                menuItem.handler(event, setOpenUserMenu, openUserMenu, socket);
                            }
                        }}>
                            {menuItem.icon}
                            <br />
                            {menuItem.title}
                        </button>
                    ))
                )}
            </DialogContent>
        </BootstrapDialog>
    );
}

