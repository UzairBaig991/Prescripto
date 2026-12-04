import Header from '../components/Header';
import SpecialityMenu from '../components/SpecialityMenu';
import SymptomHelper from '../components/SymptomHelper';
import TopDoctors from '../components/TopDoctors';
import HowItWorks from '../components/HowItWorks';
import Banner from '../components/Banner';

const Home = () => {
  return (
    <div>
      <Header />
      <SpecialityMenu />
      <SymptomHelper />
      <TopDoctors />
      <HowItWorks />
      <Banner />
    </div>
  );
};

export default Home;
