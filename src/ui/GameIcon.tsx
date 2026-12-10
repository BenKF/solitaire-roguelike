import type { ComponentType, SVGProps } from 'react';
import type { IconName } from '../game/icons';

import YellowHeart from '~icons/noto/yellow-heart';
import GemStone from '~icons/noto/gem-stone';
import FourLeafClover from '~icons/noto/four-leaf-clover';
import SpadeSuit from '~icons/noto/spade-suit';
import SlotMachine from '~icons/noto/slot-machine';
import GameDie from '~icons/noto/game-die';
import PigFace from '~icons/noto/pig-face';
import PoundBanknote from '~icons/noto/pound-banknote';
import Prince from '~icons/noto/prince';
import Shrimp from '~icons/noto/shrimp';
import Abacus from '~icons/noto/abacus';
import Pool8Ball from '~icons/noto/pool-8-ball';
import Eye from '~icons/noto/eye';
import WindFace from '~icons/noto/wind-face';
import Stopwatch from '~icons/noto/stopwatch';
import Label from '~icons/noto/label';
import Broom from '~icons/noto/broom';
import Mirror from '~icons/noto/mirror';
import Keycap7 from '~icons/noto/keycap-7';
import ClassicalBuilding from '~icons/noto/classical-building';
import Ticket from '~icons/noto/ticket';
import Detective from '~icons/noto/detective';
import Crown from '~icons/noto/crown';
import Bullseye from '~icons/noto/bullseye';
import Snowflake from '~icons/noto/snowflake';
import Phoenix from '~icons/noto/phoenix';
import InfinityIcon from '~icons/noto/infinity';
import Coin from '~icons/noto/coin';
import Megaphone from '~icons/noto/megaphone';
import PersonJuggling from '~icons/noto/person-juggling';
import Sparkles from '~icons/noto/sparkles';
import RepeatButton from '~icons/noto/repeat-button';
import House from '~icons/noto/house';
import Crab from '~icons/noto/crab';
import Scroll from '~icons/noto/scroll';
import Firecracker from '~icons/noto/firecracker';
import Hole from '~icons/noto/hole';
import Rock from '~icons/noto/rock';
import HoneyPot from '~icons/noto/honey-pot';
import Receipt from '~icons/noto/receipt';
import BrokenHeart from '~icons/noto/broken-heart';
import ShuffleTracksButton from '~icons/noto/shuffle-tracks-button';
import WrappedGift from '~icons/noto/wrapped-gift';
import ClownFace from '~icons/noto/clown-face';
import Footprints from '~icons/noto/footprints';
import Kangaroo from '~icons/noto/kangaroo';
import MagicWand from '~icons/noto/magic-wand';
import Envelope from '~icons/noto/envelope';
import Package from '~icons/noto/package';
import Joker from '~icons/noto/joker';
import RedQuestionMark from '~icons/noto/red-question-mark';
import SkullAndCrossbones from '~icons/noto/skull-and-crossbones';
import Ogre from '~icons/noto/ogre';
import Bed from '~icons/noto/bed';
import MoneyBag from '~icons/noto/money-bag';
import RedHeart from '~icons/noto/red-heart';
import FlowerPlayingCards from '~icons/noto/flower-playing-cards';
import Trophy from '~icons/noto/trophy';
import Fire from '~icons/noto/fire';

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

export const ICONS: Record<IconName, IconComponent> = {
  'yellow-heart': YellowHeart,
  'gem-stone': GemStone,
  'four-leaf-clover': FourLeafClover,
  'spade-suit': SpadeSuit,
  'slot-machine': SlotMachine,
  'game-die': GameDie,
  'pig-face': PigFace,
  'pound-banknote': PoundBanknote,
  'prince': Prince,
  'shrimp': Shrimp,
  'abacus': Abacus,
  'pool-8-ball': Pool8Ball,
  'eye': Eye,
  'wind-face': WindFace,
  'stopwatch': Stopwatch,
  'label': Label,
  'broom': Broom,
  'mirror': Mirror,
  'keycap-7': Keycap7,
  'classical-building': ClassicalBuilding,
  'ticket': Ticket,
  'detective': Detective,
  'crown': Crown,
  'bullseye': Bullseye,
  'snowflake': Snowflake,
  'phoenix': Phoenix,
  'infinity': InfinityIcon,
  'coin': Coin,
  'megaphone': Megaphone,
  'person-juggling': PersonJuggling,
  'sparkles': Sparkles,
  'repeat-button': RepeatButton,
  'house': House,
  'crab': Crab,
  'scroll': Scroll,
  'firecracker': Firecracker,
  'hole': Hole,
  'rock': Rock,
  'honey-pot': HoneyPot,
  'receipt': Receipt,
  'broken-heart': BrokenHeart,
  'shuffle-tracks-button': ShuffleTracksButton,
  'wrapped-gift': WrappedGift,
  'clown-face': ClownFace,
  'footprints': Footprints,
  'kangaroo': Kangaroo,
  'magic-wand': MagicWand,
  'envelope': Envelope,
  'package': Package,
  'joker': Joker,
  'red-question-mark': RedQuestionMark,
  'skull-and-crossbones': SkullAndCrossbones,
  'ogre': Ogre,
  'bed': Bed,
  'money-bag': MoneyBag,
  'red-heart': RedHeart,
  'flower-playing-cards': FlowerPlayingCards,
  'trophy': Trophy,
  'fire': Fire,
};

export function GameIcon({ name, size = 1, className = '', style }: {
  name: IconName;
  /** em multiplier (scales with font-size) */
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const C = ICONS[name];
  return (
    <C
      className={`game-icon ${className}`}
      width={`${size}em`}
      height={`${size}em`}
      style={{ verticalAlign: '-0.15em', ...style }}
      aria-hidden
    />
  );
}
