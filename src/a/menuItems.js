import AccountCircleIcon from '@mui/icons-material/PersonOutlineRounded';
import NotificationsIcon from '@mui/icons-material/NotificationsNoneRounded';
import DevicesIcon from '@mui/icons-material/DevicesRounded';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import Swal from 'sweetalert2';
import DevicesMenu from './DevicesMenu';

export const menuItems = [
    {
        title: "Account",
        subtitle: "Name, photo and username",
        icon: <AccountCircleIcon fontSize="large" />,
        handler: (event, setOpenUserMenu, openUserMenu) => {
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
        subtitle: "Sounds and alerts",
        icon: <NotificationsIcon fontSize="large" />,
        handler: (event, setOpenUserMenu, openUserMenu) => {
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
        subtitle: "Active sessions",
        icon: <DevicesIcon fontSize="large" />,
        component: ({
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
        danger: true,
        icon: <LogoutIcon fontSize="large" />,
        handler: (event, setOpenUserMenu, openUserMenu) => {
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
