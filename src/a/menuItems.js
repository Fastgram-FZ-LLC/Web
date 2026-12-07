import AccountCircleIcon from '@mui/icons-material/PersonOutlineRounded';
import NotificationsIcon from '@mui/icons-material/NotificationsNoneRounded';
import DevicesIcon from '@mui/icons-material/DevicesRounded';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import DevicesMenu from './DevicesMenu';
import AccountMenu from './AccountMenu';
import LogoutConfirm from './LogoutConfirm';
import NotificationsMenu from './NotificationsMenu';

export const menuItems = [
    {
        title: "Account",
        icon: <AccountCircleIcon fontSize="large" />,
        component: (props) => <AccountMenu {...props}/>,
    },
    {
        title: "Notifications",
        icon: <NotificationsIcon fontSize="large" />,
        component: (props) => <NotificationsMenu {...props}/>,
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
