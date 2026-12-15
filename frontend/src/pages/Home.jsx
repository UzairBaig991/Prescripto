import Header from '../components/Header';
import LiveStatsStrip from '../components/LiveStatsStrip';
import NextVisitBanner from '../components/NextVisitBanner';
import SpecialityMenu from '../components/SpecialityMenu';
import SymptomHelper from '../components/SymptomHelper';
import TopDoctors from '../components/TopDoctors';
import HowItWorks from '../components/HowItWorks';
import Banner from '../components/Banner';
import Reveal from '../components/Reveal';

const Home = () => {
  return (
    <div>
      <Header />
      <LiveStatsStrip />
      <NextVisitBanner />
      <Reveal><SpecialityMenu /></Reveal>
      <Reveal><SymptomHelper /></Reveal>
      <Reveal><TopDoctors /></Reveal>
      <Reveal><HowItWorks /></Reveal>
      <Reveal><Banner /></Reveal>
    </div>
  );
};

export default Home;
