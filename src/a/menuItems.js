import AccountCircleIcon from '@mui/icons-material/PersonOutlineRounded';
import NotificationsIcon from '@mui/icons-material/NotificationsNoneRounded';
import DevicesIcon from '@mui/icons-material/DevicesRounded';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import Swal from 'sweetalert2';
import DevicesMenu from './DevicesMenu';
import LogoutConfirm from './LogoutConfirm';

export const menuItems = [
    {
        title: "Account",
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
        icon: <DevicesIcon fontSize="large" />,
        component: (props) => <DevicesMenu {...props}/>,
    },
    {
        title: "Log out",
        danger: true,
        icon: <LogoutIcon fontSize="large" />,
        component: ({setSelectedMenu}) => <LogoutConfirm setSelectedMenu={setSelectedMenu}/>,
    }
];
