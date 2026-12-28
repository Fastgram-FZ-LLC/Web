import AccountCircleIcon from '@mui/icons-material/PersonOutlineRounded';
import NotificationsIcon from '@mui/icons-material/NotificationsNoneRounded';
import DevicesIcon from '@mui/icons-material/DevicesRounded';
import PaletteIcon from '@mui/icons-material/PaletteOutlined';
import CampaignIcon from '@mui/icons-material/CampaignOutlined';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import PrivacyIcon from '@mui/icons-material/LockOutlined';
import StorageIcon from '@mui/icons-material/StorageRounded';
import TranslateIcon from '@mui/icons-material/TranslateRounded';
import DevicesMenu from './DevicesMenu';
import DataMenu from './DataMenu';
import LanguageMenu from './LanguageMenu';
import PrivacyMenu from './PrivacyMenu';
import AccountMenu from './AccountMenu';
import LogoutConfirm from './LogoutConfirm';
import NotificationsMenu from './NotificationsMenu';
import AppearanceMenu from './AppearanceMenu';
import ChannelsMenu from './Channels';

export const menuItems = [
    {
        title: "Account",
        icon: <AccountCircleIcon fontSize="large" />,
        component: (props) => <AccountMenu {...props}/>,
    },
    {
        title: "Channels and groups",
        icon: <CampaignIcon fontSize="large" />,
        component: (props) => <ChannelsMenu {...props}/>,
    },
    {
        title: "Notifications",
        icon: <NotificationsIcon fontSize="large" />,
        component: (props) => <NotificationsMenu {...props}/>,
    },
    {
        title: "Privacy and security",
        icon: <PrivacyIcon fontSize="large" />,
        component: (props) => <PrivacyMenu {...props}/>,
    },
    {
        title: "Appearance",
        icon: <PaletteIcon fontSize="large" />,
        component: (props) => <AppearanceMenu {...props}/>,
    },
    {
        title: "Data and storage",
        icon: <StorageIcon fontSize="large" />,
        component: (props) => <DataMenu {...props}/>,
    },
    {
        title: "Language",
        icon: <TranslateIcon fontSize="large" />,
        component: (props) => <LanguageMenu {...props}/>,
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
