import { Nav } from './components/Nav'
import { Hero } from './components/Hero'
import { ShiftStrip } from './components/ShiftStrip'
import { Pillars } from './components/Pillars'
import { BlockBento } from './components/BlockBento'
import { HowItWorks } from './components/HowItWorks'
import { Models } from './components/Models'
import { Faq } from './components/Faq'
import { FinalCta } from './components/FinalCta'
import { Footer } from './components/Footer'

export function App() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <ShiftStrip />
        <Pillars />
        <BlockBento />
        <HowItWorks />
        <Models />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  )
}
