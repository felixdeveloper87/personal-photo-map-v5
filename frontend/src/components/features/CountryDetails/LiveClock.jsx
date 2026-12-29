import { memo, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { chakra } from '@chakra-ui/react';
import moment from 'moment-timezone';

function LiveClock({ offsetSeconds, showDate = false, ...props }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const local = offsetSeconds == null ? moment(now) : moment.utc(now).utcOffset(offsetSeconds / 60);
  return (
    <chakra.span {...props}>
      <time dateTime={local.toISOString(true)}>{local.format('HH:mm:ss')}</time>
      {showDate && <span>{local.format('D MMM YYYY')}</span>}
      {showDate && <span>{offsetSeconds == null ? 'Your time' : 'UTC' + local.format('Z').replace('-', '−')}</span>}
    </chakra.span>
  );
}

LiveClock.propTypes = { offsetSeconds: PropTypes.number, showDate: PropTypes.bool };
export default memo(LiveClock);
