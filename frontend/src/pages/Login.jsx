import React, { useContext, useEffect, useState } from 'react'
import { AppContext } from '../Context/AppContext'
import axios from 'axios'
import { toast } from 'react-toastify'
import { useLocation, useNavigate } from 'react-router-dom'

const Login = () => {

  const { backendUrl, token, setToken } = useContext(AppContext)
  const navigate = useNavigate()
  const location = useLocation()

  const [state, setState] = useState('Sign Up')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const onSubmitHandler = async (event)=>{
   event.preventDefault()

  try{
    setLoading(true)

    if(state === 'Sign Up') {

      const {data} = await axios.post(backendUrl + '/api/user/register', {name,password,email})
      if (data.success) {
        setToken(data.token)
      } else {
        toast.error(data.message)
      }

    } else {
      const {data} = await axios.post(backendUrl + '/api/user/login', {password,email})
      if (data.success) {
        setToken(data.token)
      } else {
        toast.error(data.message)
      }

    }
  } catch (error) {
    toast.error(error.response?.data?.message || 'Unable to sign in. Please try again.')
  } finally {
    setLoading(false)
  }
}

  useEffect(()=>{
    if(token) {
      navigate(location.state?.from?.pathname || '/', { replace: true })
    }
  },[token, navigate, location.state])
  return (
    <form onSubmit={onSubmitHandler}className='min-h-[80vh] flex items-center'>
  <div className='flex flex-col gap-3 m-auto items-start p-8 min-w-[340px] sm:min-w-96 border rounded-xl text-zinc-600 text-sm shadow-lg'>
    <p className='text-2xl font-semibold'>{state === 'Sign Up' ? "Create Account" : "Login"}</p>
    <p>Please {state === 'Sign Up' ? "sign up" : "log in"} to book appointment</p>
    {
      state === "Sign Up" && <div  className='w-full'>
      <p>Full Name</p>
      <input className='border border-zinc-300 rounded w-full p-2 mt-1' type="text" autoComplete="name" onChange={(e) => setName(e.target.value)} value={name} required />
    </div>
    }
    
    
    <div className='w-full'>
      <p>Email</p>
      <input className='border border-zinc-300 rounded w-full p-2 mt-1' type="email" autoComplete="email" onChange={(e) => setEmail(e.target.value)} value={email} required />
    </div>
    
    <div className='w-full'>
      <div className='flex items-center justify-between'>
        <p>Password</p>
        <button type='button' onClick={() => setShowPassword((prev) => !prev)} className='text-xs text-primary hover:underline'>
          {showPassword ? 'Hide' : 'Show'}
        </button>
      </div>
      <input className='border border-zinc-300 rounded w-full p-2 mt-1' type={showPassword ? 'text' : 'password'} minLength={state === 'Sign Up' ? 8 : undefined} autoComplete={state === 'Sign Up' ? 'new-password' : 'current-password'} onChange={(e) => setPassword(e.target.value)} value={password} required />
    </div>
    
    <button type='submit' disabled={loading} className='bg-primary text-white w-full py-2 rounded-md text-base disabled:cursor-not-allowed disabled:opacity-60'>{loading ? 'Please wait…' : state === 'Sign Up' ? "Create Account" : "Login"} </button>
  {
    state ==="Sign Up"
    ? <p>Already Have an account? <span onClick={()=> setState('Login')} className='text-primary underline cursor-pointer'>Login here</span></p>
    : <p>Create an new account <span onClick={()=> setState('Sign Up')} className='text-primary underline cursor-pointer' >click here</span></p>
  }
   </div>
</form>

  )
}

export default Login