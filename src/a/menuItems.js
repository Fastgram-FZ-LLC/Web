import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import NotificationsIcon from '@mui/icons-material/Notifications';
import DevicesIcon from '@mui/icons-material/Devices';
import LogoutIcon from '@mui/icons-material/Logout';
import Swal from 'sweetalert2';
import DevicesMenu from './DevicesMenu';

export const menuItems = [
    {
        title: "Account",
        icon: <AccountCircleIcon fontSize="large" />,
        handler: (event, setOpenUserMenu, openUserMenu, socket) => {
            setOpenUserMenu(false);

            Swal.fire({
                title: 'Fastgram',
                text: 'This item is not ready yet.',
                icon: 'error',
                showCancelButton: false,
                confirmButtonText: 'OK',
            }).then((result) => {
                setOpenUserMenu(true);

            });
        }
    },
    {
        title: "Notifications",
        icon: <NotificationsIcon fontSize="large" />,
        handler: (event, setOpenUserMenu, openUserMenu, socket) => {
            setOpenUserMenu(false);

            Swal.fire({
                title: 'Fastgram',
                text: 'This item is not ready yet.',
                icon: 'error',
                showCancelButton: false,
                confirmButtonText: 'OK',
            }).then((result) => {
                setOpenUserMenu(true);

            });
        }
    },
    {
        title: "Devices",
        icon: <DevicesIcon fontSize="large" />,
        component: ({
                        socket,
                        KEYS,
                        setOpenUserMenu,
                        selectedMenu,
                        setSelectedMenu,
                        setOpenCurrDeviceDrawer,
                        setCurrDeviceData,
                        setCurrDeviceHash,
                        devices,
                        setDevices
                    }) => (
            <DevicesMenu
                socket={socket}
                KEYS={KEYS}
                setOpenUserMenu={setOpenUserMenu}
                selectedMenu={selectedMenu}
                setSelectedMenu={setSelectedMenu}
                setOpenCurrDeviceDrawer={setOpenCurrDeviceDrawer}
                setCurrDeviceData={setCurrDeviceData}
                setCurrDeviceHash={setCurrDeviceHash}
                devices={devices}
                setDevices={setDevices}
            />
        )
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
