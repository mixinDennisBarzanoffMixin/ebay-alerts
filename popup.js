document.getElementById('addToCalendar').addEventListener('click', async () => {
  const statusElement = document.getElementById('status');
  
  try {
    console.log('Starting auction details extraction...');
    // Get the current active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    console.log('Current tab:', tab.url);
    
    // Execute content script to get auction details
    console.log('Executing content script...');
    const auctionDetails = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        console.log('Inside content script...');
        // Get the item title
        const titleElement = document.querySelector('[data-testid="x-item-title"] > h1 > span');
        if (!titleElement) {
          throw new Error('Could not find item title');
        }
        const title = titleElement.textContent.trim();
        console.log('Found title:', title);

        // Get the auction end time
        const timeElement = document.querySelector('[data-testid="x-end-time"] > span:last-child > span:last-child');
        if (!timeElement) {
          throw new Error('Could not find auction end time');
        }
        
        // Parse the auction end time (format: "Wednesday, 18:51")
        const timeText = timeElement.textContent.trim();
        console.log('Found time text:', timeText);
        const [dayName, timeString] = timeText.split(', ');
        
        if (!dayName || !timeString) {
          throw new Error('Invalid time format');
        }

        const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const targetDay = daysOfWeek.indexOf(dayName);
        
        if (targetDay === -1) {
          throw new Error('Invalid day name');
        }

        let endTime = new Date();
        
        // Go back to the most recent target weekday
        while (endTime.getDay() !== targetDay) {
          endTime.setDate(endTime.getDate() + 1);
        }

        const [hours, minutes] = timeString.split(':');
        endTime.setHours(parseInt(hours));
        endTime.setMinutes(parseInt(minutes));
        endTime.setSeconds(0);
        
        console.log('Calculated end time:', endTime.toISOString());

        return {
          title,
          endTime: endTime.toISOString(),
          url: window.location.href
        };
      }
    });
    
    console.log('Content script result:', auctionDetails);
    
    if (!auctionDetails[0].result) {
      throw new Error('Could not find auction details on this page');
    }

    // Get auth token
    console.log('Getting auth token...');
    const tokenData = await chrome.identity.getAuthToken({ interactive: true });
    console.log('Got auth token:', tokenData ? 'Token received' : 'No token received');
    console.log('Token details:', { tokenData });
    
    if (!tokenData || !tokenData.token) {
      throw new Error('Failed to get authentication token');
    }

    // Create calendar event
    console.log('Creating calendar event with details:', auctionDetails[0].result);
    const response = await createCalendarEvent(auctionDetails[0].result, tokenData.token);
    console.log('Calendar API response:', response);
    
    statusElement.textContent = 'Event added to calendar successfully!';
    statusElement.style.color = '#4CAF50';
  } catch (error) {
    console.error('Error occurred:', error);
    statusElement.textContent = `Error: ${error.message}`;
    statusElement.style.color = '#f44336';
  }
});

function subtractFiveMinutes(date) {
  const targetTime = new Date(date);
  targetTime.setMinutes(targetTime.getMinutes() - 5);
  return targetTime.toISOString();
}

async function createCalendarEvent(details, token) {
  details.endTime = subtractFiveMinutes(details.endTime);
  const event = {
    summary: `-w eBay Auction: ${details.title}`,
    description: `Auction ending for: ${details.title}\nLink: ${details.url}`,
    start: {
      dateTime: details.endTime,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
    },
    end: {
      dateTime: details.endTime,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
    }
  };

  console.log('Sending event to Calendar API:', event);
  
  try {
    const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(event)
    });

    const responseData = await response.json();
    console.log('Calendar API raw response:', responseData);

    if (!response.ok) {
      throw new Error(`Failed to create event: ${responseData.error?.message || 'Unknown error'}`);
    }

    return responseData;
  } catch (error) {
    console.error('Calendar API error:', error);
    throw error;
  }
} 