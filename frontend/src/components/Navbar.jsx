import React, { useContext, useState } from 'react';
import { assets } from '../assets/assets_frontend/assets';
import { NavLink, useNavigate} from 'react-router-dom';
import { AppContext } from '../Context/AppContext';

const Navbar = () => {
  const navigate = useNavigate();

  const { token, setToken } = useContext(AppContext)

  const [showMenu, setShowMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const logout = () => {
    setToken(null)
    setShowProfileMenu(false)
    setShowMenu(false)
    navigate('/')
  }

  return (
    <div className='flex items-center justify-between text-sm py-4 mb-5 border-b border-b-gray-400'>
      <img onClick={()=>navigate('/')} className='w-44 cursor-pointer' src={assets.logo} alt="Logo" />
      <ul className='hidden md:flex items-start gap-5 font-medium'>
        <NavLink to ='/'>
          <li className='py-1'>HOME</li>
        <hr className='border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden'/>
        </NavLink>
        <NavLink to ='/doctors'>
          <li className='py-1'>ALL DOCTORS</li>
        <hr className='border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden'/>
        </NavLink>
        <NavLink to ='/about'>
          <li className='py-1'>ABOUT</li>
        <hr className='border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden'/>
        </NavLink>
        <NavLink to ='/contact'>
          <li className='py-1'>CONTACT</li>
        <hr className='border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden'/>
        </NavLink>
      </ul>
      <div className='flex items-center gap-4'>
      {
      token
        ? <div className='relative hidden items-center gap-2 md:flex'>
           <button type='button' onClick={() => setShowProfileMenu((visible) => !visible)} aria-expanded={showProfileMenu} className='flex items-center gap-2'>
             <img className='w-8 rounded-full' src={assets.profile_pic} alt="" />
             <img className='w-2.5' src={assets.dropdown_icon} alt="" />
           </button>
           <div className={`absolute right-0 top-full z-20 pt-3 text-base font-medium text-gray-600 ${showProfileMenu ? 'block' : 'hidden'}`}>
        <div className='min-w-48 bg-stone-100 rounded flex flex-col gap-4 p-4'>
      <button type='button' onClick={()=>{ navigate('/my-profile'); setShowProfileMenu(false); }} className='text-left hover:text-black'>My Profile</button>
      <button type='button' onClick={()=>{ navigate('/my-appointment'); setShowProfileMenu(false); }} className='text-left hover:text-black'>My Appointments</button>
      <button type='button' onClick={logout} className='text-left hover:text-black'>Logout</button>
</div>
</div>
    </div> 
    : <button onClick={() => navigate('/login')} className='bg-primary text-white px-8 py-3 rounded-full font-light '> 
        Create account 
      </button> 
}
<img onClick={()=>setShowMenu(true)} className='w-6 md:hidden' src={assets.menu_icon} alt="" />
{/* ------- Mobile Menu ------- */}
<div className={`${showMenu ? 'fixed w-full' : 'h-0 w-0'} md:hidden right-0 top-0 bottom-0 z-20 overflow-hidden bg-white transition-all`}>
  <div className='flex items-center justify-between px-5 py-6'>
    <img className='w-36' src={assets.logo} alt="" />
    <img className='w-7' onClick={() => setShowMenu(false)} src={assets.cross_icon} alt="" />
  </div>
  <ul className='flex flex-col items-center gap-2 mt-5 px-5 text-lg font-medium'>
  <NavLink onClick={() => setShowMenu(false)} to='/'>
    <p className='px-4 py-2 rounded inline-block'>Home</p>
  </NavLink>
  <NavLink onClick={() => setShowMenu(false)} to='/doctors'>
    <p className='px-4 py-2 rounded inline-block'>ALL DOCTORS</p>
  </NavLink>
  <NavLink onClick={() => setShowMenu(false)} to='/about'>
    <p className='px-4 py-2 rounded inline-block'>ABOUT</p>
  </NavLink>
  <NavLink onClick={() => setShowMenu(false)} to='/contact'>
    <p className='px-4 py-2 rounded inline-block'>CONTACT</p>
  </NavLink>
  {token && <>
    <NavLink onClick={() => setShowMenu(false)} to='/my-profile'>
      <p className='px-4 py-2 rounded inline-block'>MY PROFILE</p>
    </NavLink>
    <NavLink onClick={() => setShowMenu(false)} to='/my-appointment'>
      <p className='px-4 py-2 rounded inline-block'>MY APPOINTMENTS</p>
    </NavLink>
    <button type='button' onClick={logout} className='px-4 py-2'>LOG OUT</button>
  </>}
</ul>
</div>


 </div>
    </div>
  );
};
export default Navbar;
