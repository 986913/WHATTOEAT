import { useState } from 'react';
import axios from '../../utils/axios';
import { useToast } from '../../hooks/useToast';
import AppToast from '../../components/AppToast';
import PageTitle from '../../components/ui/PageTitle';
import Button from '../../components/ui/Button';
import '../../styles/pages/feedback.css';

export default function Feedback() {
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { toast, success, error } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    setSubmitting(true);
    try {
      await axios.post('/feedback', { message: message.trim() });
      success('Thank you for your feedback!');
      setMessage('');
    } catch (err) {
      error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className='feedback-page'>
      <PageTitle title='Feedback' />
      <p className='feedback-subtitle'>
        Found a bug? Have a feature idea? I'd love to hear from you!
      </p>

      <form className='feedback-form' onSubmit={handleSubmit}>
        <textarea
          aria-label='Your feedback'
          rows={6}
          placeholder='Tell me what you think…'
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={1000}
          className='feedback-textarea'
        />
        <div className='feedback-char-count'>{message.length} / 1000</div>

        <Button
          variant='primary'
          type='submit'
          busy={submitting}
          disabled={!message.trim()}
        >
          Send
        </Button>
      </form>

      <p className='feedback-footer'>
        Or reach out directly at{' '}
        <a href='mailto:merylliu1994@gmail.com'>merylliu1994@gmail.com</a>
        {' / '}
        <a
          href='https://www.linkedin.com/in/mingyue-liu-22b37612a/'
          target='_blank'
          rel='noopener noreferrer'
        >
          LinkedIn
        </a>
      </p>
      <AppToast {...toast} />
    </div>
  );
}
