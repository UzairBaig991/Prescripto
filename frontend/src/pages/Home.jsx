import Header from '../components/Header';
import NextVisitBanner from '../components/NextVisitBanner';
import SpecialityMenu from '../components/SpecialityMenu';
import SymptomHelper from '../components/SymptomHelper';
import TopDoctors from '../components/TopDoctors';
import HowItWorks from '../components/HowItWorks';
import Banner from '../components/Banner';

const Home = () => {
  return (
    <div>
      <Header />
      <NextVisitBanner />
      <SpecialityMenu />
      <SymptomHelper />
      <TopDoctors />
      <HowItWorks />
      <Banner />
    </div>
  );
};

export default Home;
