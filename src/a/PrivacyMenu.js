import {useEffect, useState} from "react";
import ChevronRightIcon from "@mui/icons-material/ChevronRightRounded";
import BlockIcon from "@mui/icons-material/BlockRounded";
import PersonIcon from "@mui/icons-material/PersonOutlineRounded";
import InfoIcon from "@mui/icons-material/InfoOutlined";
import CameraIcon from "@mui/icons-material/CameraAltOutlined";
import CallIcon from "@mui/icons-material/CallOutlined";
import GroupsIcon from "@mui/icons-material/GroupsOutlined";
import ShieldIcon from "@mui/icons-material/VerifiedUserOutlined";
import DevicesIcon from "@mui/icons-material/DevicesRounded";
import {request} from "./settingsCommon";
import DevicesMenu from "./DevicesMenu";
import {AUDIENCES, BlockedPage, CallsPage, RULES, RulePage, TwoStepPage} from "./PrivacyPages";
import "./css/privacy-menu.css";

// «Privacy and security»: то же, что на Android — кто что видит, заблокированные,
// двухэтапная проверка, устройства. Подстраницы — вложенные экраны настроек (parent).

const ICONS = {
    phone_number: <PersonIcon/>,
    last_seen: <InfoIcon/>,
    profile_photo: <CameraIcon/>,
    calls: <CallIcon/>,
    groups: <GroupsIcon/>,
};

function Row({icon, title, value, onClick}) {
    return (
        <button type="button" className="profile-menu-item" onClick={onClick}>
            <span className="profile-menu-item-icon">{icon}</span>
            <span className="profile-menu-item-text">
                <span className="profile-menu-item-label">{title}</span>
            </span>
            {value != null && <span className="priv-row-value">{value}</span>}
            <ChevronRightIcon className="profile-menu-item-chevron"/>
        </button>
    );
}

export default function PrivacyMenu({selectedMenu, setSelectedMenu}) {
    const [settings, setSettings] = useState({});
    const [blocked, setBlocked] = useState(null);
    const [twoStep, setTwoStep] = useState(null);

    useEffect(() => {
        let alive = true;
        request("get-privacy-settings").then((res) => alive && setSettings(res.settings || {})).catch(() => {});
        request("get-blocked-users").then((res) => alive && setBlocked((res.users || []).length)).catch(() => {});
        request("get-two-step").then((res) => alive && setTwoStep(Boolean(res.enabled))).catch(() => {});
        return () => {
            alive = false;
        };
    }, []);

    const go = (key, title, component) => setSelectedMenu({key, title, parent: selectedMenu, component});

    return (
        <div className="devices-menu priv-menu">
            <div className="dev-section-title">Privacy</div>
            <div className="profile-menu-group">
                <Row icon={<BlockIcon/>} title="Blocked users" value={blocked == null ? "…" : String(blocked)}
                     onClick={() => go("priv-blocked", "Blocked users", () => <BlockedPage/>)}/>
                {RULES.map((rule) => {
                    const value = AUDIENCES.find((a) => a.value === settings[rule.category])?.title || "Everybody";
                    return (
                        <Row key={rule.category} icon={ICONS[rule.category]} title={rule.title} value={value}
                             onClick={() => go(`priv-${rule.category}`, rule.title,
                                 () => (rule.category === "calls" ? <CallsPage/> : <RulePage category={rule.category}/>))}/>
                    );
                })}
            </div>

            <div className="dev-section-title">Security</div>
            <div className="profile-menu-group">
                <Row icon={<ShieldIcon/>} title="Two-step verification"
                     value={twoStep == null ? "…" : twoStep ? "On" : "Off"}
                     onClick={() => go("priv-two-step", "Two-step verification", (props) => <TwoStepPage {...props}/>)}/>
                <Row icon={<DevicesIcon/>} title="Devices" value={null}
                     onClick={() => go("priv-devices", "Devices", (props) => <DevicesMenu {...props}/>)}/>
            </div>
        </div>
    );
}
