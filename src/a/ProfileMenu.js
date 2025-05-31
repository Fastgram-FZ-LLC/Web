import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import { styled } from '@mui/material/styles';
import "./css/profile-menu.css";
import LogoutIcon from '@mui/icons-material/Logout';
import Swal from 'sweetalert2';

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


const menuItems = [
    {
        title: "Log out",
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

export default function ProfileMenu ({title, openUserMenu, setOpenUserMenu}) {

    return (
      <>
          <BootstrapDialog
              onClose={(event) => {setOpenUserMenu(false);}}
              aria-labelledby="ProfileMenuTitle"
              open={openUserMenu}
              id="ProfileMenuModal"
          >
              <DialogTitle sx={{ m: 0, p: 2 }} id="ProfileMenuTitle">
                  {title}
              </DialogTitle>
              <IconButton
                  aria-label="close"
                  onClick={(event) => {setOpenUserMenu(false);}}
                  sx={(theme) => ({
                      position: 'absolute',
                      right: 8,
                      top: 8,
                      color: theme.palette.grey[500],
                  })}
              >
                  <CloseIcon />
              </IconButton>
              <DialogContent dividers style={{display: 'flex', flexDirection: 'column'}}>
                  {menuItems.map((menuItem) => (
                      <button style={{
                          background: "none",
                          border: "none",
                          fontSize: 25,
                          cursor: "pointer",
                      }} onClick={(event) => menuItem.handler(event, setOpenUserMenu, openUserMenu)}>
                      {menuItem.icon}
                          <br/>
                          {menuItem.title}
                      </button>
                  ))}
              </DialogContent>
          </BootstrapDialog>
      </>
    );
}