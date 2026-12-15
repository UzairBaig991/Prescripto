import React, { useContext, useEffect, useState } from 'react'
import { AppContext } from '../Context/AppContext'
import getAssetUrl from '../utils/imageUrl'
import { useNavigate } from 'react-router-dom'
import { assets } from '../assets/assets_frontend/assets'

const RelatedDoctor = ({ speciality, docId }) => {
  const { doctors, backendUrl } = useContext(AppContext)
  const navigate = useNavigate()

  const [relDoc, setRelDocs] = useState([])

  useEffect(() => {
    if (doctors.length > 0 && speciality) {
      const doctorsData = doctors.filter((doc) => doc.speciality === speciality && doc._id !== docId)
      setRelDocs(doctorsData)
    }
  }, [doctors, speciality, docId])

  if (relDoc.length === 0) return null

  return (
    <div className='flex flex-col items-center gap-4 my-16 text-gray-900 md:mx-10'>
      <h2 className='text-3xl font-semibold'>Related <span className='fx-text'>specialists</span></h2>
      <p className='sm:w-1/3 text-center text-sm'>
        Other {speciality} doctors you can book.
      </p>

      <div className='w-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 pt-5 gap-y-6 px-3 sm:px-0'>
        {relDoc.slice(0, 5).map((item) => (
          <div
            onClick={() => {
              navigate(`/appointment/${item._id}`)
              window.scrollTo(0, 0)
            }}
            className='fx-card border border-indigo-200 rounded-2xl overflow-hidden cursor-pointer bg-white'
            key={item._id}
          >
            <img
              className='fx-zoom bg-blue-50 w-full h-48 object-cover'
              src={getAssetUrl(item.image, backendUrl) || assets.profile_pic}
              alt={item.name}
              onError={(event) => { event.currentTarget.src = assets.profile_pic; }}
            />
            <div className='p-4'>
              <div className={`flex items-center gap-2 text-sm ${item.available ? 'text-green-500' : 'text-gray-500'}`}>
                <p className={`w-2 h-2 rounded-full ${item.available ? 'bg-green-500' : 'bg-gray-400'}`}></p>
                <p>{item.available ? 'Available' : 'Unavailable'}</p>
              </div>
              <p className='text-gray-900 text-lg font-medium'>{item.name}</p>
              <p className='text-gray-600 text-sm'>{item.speciality}</p>
            </div>
          </div>
        ))}
      </div>

      <button
        onClick={() => {
          navigate('/doctors')
          window.scrollTo(0, 0)
        }}
        className='bg-primary text-white px-10 py-3 rounded-full mt-10 font-medium'
      >
        View all doctors
      </button>
    </div>
  )
}

export default RelatedDoctor
